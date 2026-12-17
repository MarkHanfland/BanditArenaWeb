/**
 * FR-SW-CFG-011 Venue Simulator page logic without React: what a run's state means on screen, which
 * venues a run may use, and the loop that keeps an open page up to date with a run.
 */

/** How often the page asks about a run that is going. */
export const TICK_INTERVAL_MS = 1000
/** Failed requests in a row before the page stops asking and says so. */
export const TICK_MAX_FAILURES = 5
/** Longest wait between retries. */
export const TICK_BACKOFF_CEILING_MS = 15000
/** A batch run, or a setup, that has not finished by now was cut off on the server. */
export const ABANDONED_MS = 90_000

/** These have their own controls at the top of the page. */
const OWN_CONTROLS = new Set([
  'target.venueId', 'target.expectedProfile', 'execution.mode', 'execution.clockMode', 'execution.speed',
])

const ENDED = new Set(['passed', 'failed', 'stopped', 'resetting', 'reset'])

export const runEnded = (run) => !run || ENDED.has(run.status)
/** Pause, Step, and the other commands work on these. */
export const runTakesCommands = (run) => ['live', 'paused'].includes(run?.status)
/** The page has something to wait for. */
export const runIsMoving = (run) => Boolean(run) && (
  ['starting', 'running'].includes(run.status)
  || (run.status === 'live' && run.clock?.clockMode !== 'stepped')
)

export function appliesToMode(entry, modeId) {
  return !entry?.modes?.length || entry.modes.includes(modeId)
}

/** The settings a venue type uses, in sections, without the ones shown elsewhere on the page. */
export function settingSections(fieldCatalog, modeId) {
  const sections = new Map()
  for (const field of fieldCatalog || []) {
    if (OWN_CONTROLS.has(field.path) || !appliesToMode(field, modeId)) continue
    if (!sections.has(field.section)) sections.set(field.section, { section: field.section, fields: [] })
    sections.get(field.section).fields.push(field)
  }
  return [...sections.values()]
}

/** Venues offered for a venue type. One that does not exist yet is made by the run, so it fits any. */
export function targetsForMode(targets, modeId) {
  return (targets || []).filter((t) => !t.exists || t.profile === modeId)
}

const STATUS_WORDS = {
  starting: 'Setting up',
  running: 'Running',
  live: 'Live',
  paused: 'Paused',
  passed: 'Passed',
  failed: 'Failed',
  stopped: 'Stopped',
  resetting: 'Removing',
  reset: 'Removed',
}
export const statusWord = (run) => STATUS_WORDS[run?.status] || run?.status || ''
export const statusColor = (run) => ({ passed: 'success', live: 'info', failed: 'error', paused: 'warning' }[run?.status] || 'default')

export const STEP_MARKS = {
  pass: { label: 'Pass', color: 'success' },
  fail: { label: 'Fail', color: 'error' },
  skip: { label: 'Skipped', color: 'default' },
  retry: { label: 'Retry', color: 'warning' },
  refused: { label: 'Refused', color: 'default' },
}

/** Why a run failed: its failing steps, without the closing line that only says that it did. */
export function runProblems(run) {
  const failed = (run?.steps || []).filter((s) => s.status === 'fail')
  const reasons = failed.filter((s) => s.detail !== 'Script finished with failed steps')
  return (reasons.length ? reasons : failed).map((s) => `${s.stepId}: ${s.detail}`)
}

/** The message for a run that was just started or has just ended. */
export function runNotice(run) {
  const title = run?.script?.title || run?.presetId || 'Run'
  if (run?.status === 'failed') return { severity: 'error', text: `${title} failed`, lines: runProblems(run) }
  if (run?.status === 'passed') return { severity: 'success', text: `${title} passed`, lines: [] }
  if (run?.status === 'live') return { severity: 'success', text: `Live run started · ${title}`, lines: [] }
  return { severity: 'info', text: `${title}: ${statusWord(run).toLowerCase()}`, lines: [] }
}

/** Events that need no more work, as a share of all of them. */
export function runProgress(run) {
  const events = run?.script?.events || []
  if (!events.length) return 0
  return Math.round((events.filter((e) => e.status !== 'pending').length / events.length) * 100)
}

/** Where Jump to end goes: the last event of this run's own script. */
export const lastEventSec = (run) => Math.max(0, ...(run?.script?.events || []).map((e) => Number(e.atSec) || 0))

/** The request was cut off while the server carried on. A refusal carries a code; this does not. */
export const requestCutOff = (res) => Boolean(res?.error) && !res.code
  && /timeout|timed out|504|network error/i.test(String(res.error))

/** The run a cut-off start left behind on this venue. */
export function findStartedRun(runs, venueId, sinceMs) {
  return (runs || []).find((run) => run.venueId === venueId && Date.parse(run.createdAt || '') >= sinceMs) || null
}

export const runAbandoned = (run, nowMs = Date.now()) => ['starting', 'running'].includes(run?.status)
  && nowMs - Date.parse(run.createdAt || '') > ABANDONED_MS

/**
 * Keep asking about a run until it ends. Nothing is asked while the tab is hidden: the server moves
 * the run by itself, and coming back to the tab picks it up again at once. Returns a stop function.
 */
export function createRunLoop({
  ask, onRun, onError, onEnd, doc = globalThis.document, setTimer = setTimeout, clearTimer = clearTimeout,
}) {
  let stopped = false
  let inFlight = false
  let failures = 0
  let timer = null

  function schedule(delayMs) {
    if (stopped) return
    timer = setTimer(() => { timer = null; step() }, delayMs)
  }

  async function step() {
    if (stopped || inFlight || doc?.hidden) return
    inFlight = true
    try {
      const res = await ask()
      if (stopped) return
      if (res.error) {
        failures += 1
        const givenUp = failures >= TICK_MAX_FAILURES
        onError(givenUp
          ? `${res.error} Updates stopped after ${failures} failed tries. Reload the page to go on.`
          : `${res.error} Trying again.`)
        if (givenUp) stopped = true
        else schedule(Math.min(TICK_BACKOFF_CEILING_MS, TICK_INTERVAL_MS * (2 ** failures)))
        return
      }
      if (failures) onError('')
      failures = 0
      const run = res.data?.run || null
      onRun(run)
      if (!runIsMoving(run)) {
        stopped = true
        if (run && runEnded(run)) onEnd(run)
        return
      }
      // Another request is moving the run: wait until it can be done.
      const wait = res.data?.tickBusy ? Number(res.data.retryAfterMs) || 0 : 0
      schedule(Math.min(TICK_BACKOFF_CEILING_MS, Math.max(TICK_INTERVAL_MS, wait)))
    } finally {
      inFlight = false
    }
  }

  const onVisible = () => { if (!doc.hidden && !timer) step() }
  doc?.addEventListener?.('visibilitychange', onVisible)
  step()
  return function stop() {
    stopped = true
    if (timer) clearTimer(timer)
    doc?.removeEventListener?.('visibilitychange', onVisible)
  }
}
