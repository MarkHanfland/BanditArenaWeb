import test from 'node:test'
import assert from 'node:assert/strict'
import { MENU_LEAF_CATALOG } from '../../nav/consoleMenu.js'
import { getAllowedMenuIds } from '../../auth/rolePermissions.js'
import {
  TICK_BACKOFF_CEILING_MS, TICK_MAX_FAILURES, createRunLoop, findStartedRun, requestCutOff, runAbandoned,
  runNotice, runProgress, settingSections, targetsForMode,
} from './venueSimulatorRun.js'

test('venue simulator menu is implemented and cloud-admin only', () => {
  const leaf = MENU_LEAF_CATALOG.find((l) => l.id === 'venue-simulator')
  assert.ok(leaf)
  assert.equal(leaf.implemented, true)
  assert.equal(leaf.scope, 'root')
  assert.ok(leaf.policyProfiles.includes('home'))
  assert.ok(leaf.policyProfiles.includes('booking'))

  const admin = new Set(getAllowedMenuIds({ groups: ['bandit-cloud-admin'] }))
  assert.ok(admin.has('venue-simulator'))

  const owner = new Set(getAllowedMenuIds({ groups: ['bandit-account-owner'] }))
  assert.equal(owner.has('venue-simulator'), false)

  const venueAdmin = new Set(getAllowedMenuIds({ groups: ['bandit-venue-admin'] }))
  assert.equal(venueAdmin.has('venue-simulator'), false)
})

test('venue simulator cloud client exposes saved configuration APIs', async () => {
  const { readFile } = await import('node:fs/promises')
  const { fileURLToPath } = await import('node:url')
  const { dirname, join } = await import('node:path')
  const here = dirname(fileURLToPath(import.meta.url))
  const client = await readFile(join(here, '../../api/cloud/client.js'), 'utf8')
  const index = await readFile(join(here, '../../api/cloud/index.js'), 'utf8')
  for (const name of [
    'listVenueSimulatorConfigs',
    'saveVenueSimulatorConfig',
    'deleteVenueSimulatorConfig',
    'tickVenueSimulatorRun',
    'controlVenueSimulatorRun',
    'injectVenueSimulatorEvent',
  ]) {
    assert.match(client, new RegExp(`export async function ${name}`))
    assert.match(index, new RegExp(name))
  }
})

test('venue simulator client times out just inside the API Gateway cap', async () => {
  const { readFile } = await import('node:fs/promises')
  const { fileURLToPath } = await import('node:url')
  const { dirname, join } = await import('node:path')
  const here = dirname(fileURLToPath(import.meta.url))
  const client = await readFile(join(here, '../../api/cloud/client.js'), 'utf8')
  // API Gateway REST cuts the integration at 29 s. Waiting longer only hides a 504 behind
  // a spinner, so the client must fail at or under that.
  const match = client.match(/SIMULATOR_TIMEOUT_MS\s*=\s*(\d+)/)
  assert.ok(match, 'client should define SIMULATOR_TIMEOUT_MS')
  const timeoutMs = Number(match[1])
  assert.ok(timeoutMs > 5000, `timeout ${timeoutMs} is too short for a simulator call`)
  assert.ok(timeoutMs <= 29000, `timeout ${timeoutMs} exceeds the 29 s API Gateway cap`)
  assert.match(client, /tickVenueSimulatorRun[\s\S]*timeout:\s*SIMULATOR_TIMEOUT_MS/)
})

/** A loop with a hand-driven clock and tab. */
function loopRig(answers) {
  const seen = { asked: 0, runs: [], errors: [], ended: [], waits: [] }
  let pending = null
  let onVisible = null
  const doc = {
    hidden: false,
    addEventListener: (_, fn) => { onVisible = fn },
    removeEventListener: () => { onVisible = null },
  }
  const settle = () => new Promise((resolve) => { setImmediate(resolve) })
  const stop = createRunLoop({
    ask: async () => { seen.asked += 1; return answers(seen.asked) },
    onRun: (run) => seen.runs.push(run),
    onError: (text) => seen.errors.push(text),
    onEnd: (run) => seen.ended.push(run),
    doc,
    setTimer: (fn, ms) => { seen.waits.push(ms); pending = fn; return 1 },
    clearTimer: () => { pending = null },
  })
  return {
    seen,
    stop,
    settle,
    next: async () => { const fn = pending; pending = null; fn?.(); await settle() },
    tab: async (hidden) => { doc.hidden = hidden; onVisible?.(); await settle() },
    waiting: () => Boolean(pending),
  }
}
const going = { status: 'live', clock: { clockMode: 'accelerated' } }

test('G-108: a run picks up again when its tab comes back, as often as that happens', async () => {
  const rig = loopRig(() => ({ data: { run: going } }))
  await rig.settle()
  for (let i = 0; i < 2; i += 1) {
    const before = rig.seen.asked
    await rig.tab(true)
    await rig.next()
    assert.equal(rig.seen.asked, before, 'nothing is asked while hidden')
    await rig.tab(false)
    assert.equal(rig.seen.asked, before + 1)
    await rig.next()
    assert.equal(rig.seen.asked, before + 2)
  }
  await rig.tab(false)
  assert.equal(rig.seen.waits.length, rig.seen.asked, 'one timer at a time')
  rig.stop()
  assert.equal(rig.waiting(), false)
})

test('the loop backs off, gives up, and clears its message when the cloud answers again', async () => {
  const rig = loopRig(() => ({ error: 'No connection.' }))
  await rig.settle()
  for (let i = 0; i < 10; i += 1) await rig.next()
  assert.equal(rig.seen.asked, TICK_MAX_FAILURES)
  assert.ok(rig.seen.waits.every((ms, i) => ms <= TICK_BACKOFF_CEILING_MS && (!i || ms > rig.seen.waits[i - 1])))
  assert.match(rig.seen.errors.at(-1), /Updates stopped/)

  const back = loopRig((n) => (n === 1 ? { error: 'No connection.' } : { data: { run: going } }))
  await back.settle()
  await back.next()
  assert.equal(back.seen.errors.at(-1), '')
  back.stop()
})

test('the loop waits out another request, and ends once when the run does', async () => {
  const rig = loopRig((n) => (n === 1
    ? { data: { run: going, tickBusy: true, retryAfterMs: 4000 } }
    : { data: { run: { status: 'passed' } } }))
  await rig.settle()
  assert.deepEqual(rig.seen.waits, [4000])
  await rig.next()
  assert.equal(rig.seen.ended.length, 1)
  assert.equal(rig.waiting(), false)
})

test('G-101: a run that fails to start is an error that gives the reasons', () => {
  const notice = runNotice({
    status: 'failed',
    presetId: 'booking.happy-path',
    steps: [
      { stepId: 'CFG', status: 'pass', detail: 'Venue ready' },
      { stepId: 'D9', status: 'fail', detail: 'Boundary check failed' },
      { stepId: 'LIVE', status: 'fail', detail: 'Script finished with failed steps' },
    ],
  })
  assert.equal(notice.severity, 'error')
  assert.deepEqual(notice.lines, ['D9: Boundary check failed'])
  assert.equal(runNotice({ status: 'live' }).severity, 'success')
})

test('G-101: a start that outlasts the request is found again; a refusal is not mistaken for one', () => {
  assert.equal(requestCutOff({ error: 'timeout of 28000ms exceeded', code: null }), true)
  assert.equal(requestCutOff({ error: 'Endpoint request timed out', code: null }), true)
  assert.equal(requestCutOff({ error: 'Request failed with status code 504', code: null }), true)
  assert.equal(requestCutOff({ error: 'Setup timed out', code: 'SIMULATOR_RUN_ACTIVE' }), false)
  const at = Date.parse('2026-12-16T12:00:00Z')
  const runs = [
    { runId: 'other', venueId: 'b', createdAt: '2026-12-16T12:00:01Z' },
    { runId: 'mine', venueId: 'a', createdAt: '2026-12-16T12:00:01Z' },
    { runId: 'old', venueId: 'a', createdAt: '2026-12-16T11:00:00Z' },
  ]
  assert.equal(findStartedRun(runs, 'a', at).runId, 'mine')
  assert.equal(findStartedRun(runs.slice(2), 'a', at), null)
  assert.equal(runAbandoned({ status: 'running', createdAt: '2026-12-16T12:00:00Z' }, at + 120_000), true)
  assert.equal(runAbandoned({ status: 'live', createdAt: '2026-12-16T12:00:00Z' }, at + 120_000), false)
})

test('G-111: settings and venues follow the venue type, and nothing is shown twice', () => {
  const sections = settingSections([
    { path: 'target.venueId', section: 'Target' },
    { path: 'target.applyVenueMode', section: 'Target' },
    { path: 'queue.enabled', section: 'Queue', modes: ['theme_park'] },
    { path: 'execution.speed', section: 'Execution' },
  ], 'booking')
  assert.deepEqual(sections.map((x) => [x.section, x.fields.map((f) => f.path)]), [['Target', ['target.applyVenueMode']]])
  const targets = [
    { venueId: 'a', exists: true, profile: 'booking' },
    { venueId: 'b', exists: true, profile: 'home' },
    { venueId: 'c', exists: false, profile: null },
  ]
  assert.deepEqual(targetsForMode(targets, 'booking').map((t) => t.venueId), ['a', 'c'])
})

test('progress counts skipped and refused events as dealt with', () => {
  const events = ['done', 'skipped', 'refused', 'pending'].map((status) => ({ status }))
  assert.equal(runProgress({ script: { events } }), 75)
})
