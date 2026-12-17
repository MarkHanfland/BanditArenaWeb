/** Pure helpers for the Live Queue (theme_park) console screen. */

export const FLEET_TILE = {
  ready: {
    label: 'Ready',
    border: '#263042',
    bg: '#161B22',
    detail: 'Ready',
    pillBg: 'rgba(16, 185, 129, 0.14)',
    pillColor: '#6ee7b7',
  },
  loading: {
    label: 'Loading',
    border: '#1e88e5',
    bg: 'rgba(30, 136, 229, 0.18)',
    detail: 'Loading',
  },
  in_cycle: {
    label: 'In Cycle',
    border: '#43a047',
    bg: 'rgba(67, 160, 71, 0.2)',
    detail: null,
  },
  unloading: {
    label: 'Unloading',
    border: '#f9a825',
    bg: 'rgba(249, 168, 37, 0.18)',
    detail: null,
  },
  closed: {
    label: 'Closed',
    border: '#c62828',
    bg: 'rgba(198, 40, 40, 0.22)',
    detail: 'Closed',
  },
}

export function fleetTileStyle(state) {
  return FLEET_TILE[state] || FLEET_TILE.closed
}

const STOPPED_TILE = { label: 'Safety Stop', border: '#c62828', bg: 'rgba(198, 40, 40, 0.22)', detail: 'Safety Stop' }
const OFFLINE_TILE = { label: 'Not Connected', border: '#f9a825', bg: 'rgba(249, 168, 37, 0.12)', detail: 'Not Connected' }

/** What is known about a machine before a ride: stopped, offline, failed, ok, or unknown (FR-SW-SAFE-014). */
export function gateStatusOf(machine = {}) {
  if (machine?.safetyLatched === true) return 'stopped'
  if (machine?.linkUp === false) return 'offline'
  return machine?.gate?.status || (machine?.gate?.sensedOk === false ? 'failed' : 'unknown')
}

/** A stopped or disconnected machine never reads Ready, whatever its place in the ride order. */
export function machineTileStyle(machine) {
  const gate = gateStatusOf(machine)
  if (gate === 'stopped') return STOPPED_TILE
  if (gate === 'offline') return OFFLINE_TILE
  return fleetTileStyle(machine?.dispatchState || 'ready')
}

const GATE_WORDS = {
  stopped: 'Safety stop',
  offline: 'Not connected',
  failed: 'Gate check failed',
  ok: 'Gate OK',
  unknown: 'Gate checked at start',
}
export const gateWords = (machine) => GATE_WORDS[gateStatusOf(machine)]

/** A machine that can take a party now. */
export function canTakeParty(machine) {
  if (machine?.available != null) return machine.available === true
  return (machine?.dispatchState || 'ready') === 'ready' && !['stopped', 'offline'].includes(gateStatusOf(machine))
}

export function formatWait(minutes) {
  if (minutes == null || !Number.isFinite(Number(minutes))) return '—'
  const m = Math.max(0, Math.round(Number(minutes)))
  return `${m} min`
}

export function formatCycleClock(secondsLeft, cycleSeconds) {
  const total = Math.round(Number(cycleSeconds) || 0)
  if (secondsLeft == null || !Number.isFinite(Number(secondsLeft))) {
    return total ? `— / ${formatMmSs(total)}` : null
  }
  const left = Math.max(0, Math.round(Number(secondsLeft)))
  const elapsed = total ? Math.max(0, total - left) : left
  if (!total) return formatMmSs(left)
  return `${formatMmSs(elapsed)} / ${formatMmSs(total)}`
}

export function formatMmSs(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}

export function formatTurnoverSeconds(avgSeconds) {
  if (!Number.isFinite(Number(avgSeconds))) return '—'
  return `${Math.round(Number(avgSeconds))}s`
}

export function formatUpdatedAgo(updatedAtMs, nowMs = Date.now()) {
  if (!updatedAtMs) return 'Updated —'
  const sec = Math.max(0, Math.round((nowMs - updatedAtMs) / 1000))
  if (sec < 5) return `Updated ${sec}s ago`
  if (sec < 60) return `Updated ${sec}s ago`
  return `Updated ${Math.floor(sec / 60)}m ago`
}

export function machineCounts(machines = []) {
  const counts = { ready: 0, in_cycle: 0, unloading: 0, closed: 0, loading: 0, unavailable: 0 }
  for (const m of machines) {
    const state = m.dispatchState || 'ready'
    if (state === 'ready' && !canTakeParty(m)) counts.unavailable += 1
    else if (counts[state] != null) counts[state] += 1
    else counts.closed += 1
  }
  return counts
}

export function readySubtitle(counts) {
  const missing = counts.unavailable ? ` · ${counts.unavailable} stopped or not connected` : ''
  return `${counts.in_cycle} In Cycle · ${counts.unloading} Unloading · ${counts.closed} Closed${missing}`
}

export function compareMachines(a, b) {
  return String(a?.displayName || a?.instanceId || '').localeCompare(
    String(b?.displayName || b?.instanceId || ''),
    undefined,
    { numeric: true },
  )
}

export function machineDisplayName(machine) {
  const name = String(machine?.displayName || machine?.instanceId || '').trim()
  return name || 'Machine'
}

export function bayLabel(machine) {
  const name = String(machine?.displayName || machine?.instanceId || '')
  const match = name.match(/(\d+)/)
  if (!match) return name || 'Machine'
  return `Machine ${String(match[1]).padStart(2, '0')}`
}

export function hexToRgba(hex, alpha = 0.14) {
  const raw = String(hex || '').replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return `rgba(255,255,255,${alpha})`
  const n = parseInt(raw, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

export function pillInk(hex) {
  const raw = String(hex || '').replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return '#fff'
  const n = parseInt(raw, 16)
  const y = (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000
  return y > 160 ? '#1a1204' : '#fff'
}

export function partyActionLabel(entry, verb) {
  const size = entry?.partySize || 1
  const kind = size > 1 ? 'Group' : 'Solo'
  const color = String(entry?.colorName || '').trim()
  const who = color ? `${color} ${kind}` : kind
  return `${verb} ${who} (${size})`
}

export function isBoardingEntry(entry) {
  return Boolean(entry?.calledAt || entry?.status === 'called')
}

export function waitingPositionLabel(entry, position, readyToCall = false) {
  if (position === 1 && readyToCall) return '#1 in line · Ready to call'
  const mins = entry?.estimatedWaitMinutes
  const wait = Number.isFinite(Number(mins)) ? `~${Math.round(Number(mins))} min` : '—'
  return `#${position} in line · ${wait}`
}

export function boardingClockLabel(entry) {
  const left = Number(entry?.boardingSecondsLeft)
  const size = entry?.partySize || 1
  const gate = Number(entry?.gateOkCount)
  const gates = Number.isFinite(gate) ? `${gate} of ${size} ready to dispatch` : ''
  if (!Number.isFinite(left)) return { clock: 'Boarding', gates, overdue: false }
  if (left < 0) {
    return { clock: `Boarding overdue · +${formatMmSs(Math.abs(left))}`, gates, overdue: true }
  }
  return { clock: `${formatMmSs(left)} left`, gates, overdue: false }
}

export function assignedBayList(entry, machines = []) {
  const ids = Array.isArray(entry?.assignedInstanceIds) && entry.assignedInstanceIds.length
    ? entry.assignedInstanceIds
    : (entry?.assignedInstanceId ? [entry.assignedInstanceId] : [])
  const nums = ids.map((id) => {
    const match = machines.find((machine) => machine.instanceId === id)
    return bayLabel(match || { displayName: id }).replace(/^Machine\s+/, '')
  })
  return nums.length ? `Machines ${nums.join(', ')}` : 'Machines —'
}

export function fleetHero(machine, cycleSeconds) {
  const state = machine?.dispatchState || 'ready'
  const total = Math.round(Number(cycleSeconds) || 0)
  const gate = gateStatusOf(machine)
  if (gate === 'stopped') return { primary: 'Stopped for safety', caption: '', progress: null }
  if (gate === 'offline') {
    return { primary: state === 'in_cycle' ? 'A ride was running. Go to the machine' : 'Check the machine', caption: '', progress: null }
  }
  if (state === 'in_cycle' && machine?.startStatus === 'no_answer') {
    return { primary: 'The machine has not answered. Check it', caption: '', progress: null }
  }
  if (state === 'in_cycle') {
    const left = Math.max(0, Math.round(Number(machine?.cycleSecondsLeft) || 0))
    const elapsed = total ? Math.max(0, Math.min(total, total - left)) : 0
    return {
      primary: formatMmSs(left),
      caption: machine?.startStatus === 'waiting' ? 'remaining · waiting for the machine to start' : 'remaining',
      progress: total ? Math.round((elapsed / total) * 100) : null,
    }
  }
  if (state === 'loading' && machine?.startError) {
    return { primary: `Did not start: ${machine.startError}`, caption: '', progress: null }
  }
  if (state === 'loading') {
    const left = machine?.boardingSecondsLeft
    return {
      primary: Number.isFinite(Number(left)) ? formatMmSs(left) : 'Boarding',
      caption: 'to board',
      progress: null,
    }
  }
  if (state === 'unloading') {
    const sec = machine?.unloadSeconds ?? machine?.lastTurnoverSeconds
    return {
      primary: Number.isFinite(Number(sec)) ? formatMmSs(sec) : 'Unloading',
      caption: 'unloading',
      progress: null,
    }
  }
  if (state === 'ready') return { primary: gateWords(machine), caption: '', progress: null }
  return { primary: 'Closed', caption: machine?.closedReason || '', progress: null }
}

export function fleetTileDetail(machine, cycleSeconds) {
  const style = fleetTileStyle(machine?.dispatchState)
  if (machine?.dispatchState === 'in_cycle') {
    return formatCycleClock(machine.cycleSecondsLeft, cycleSeconds || machine.targetCycleSeconds)
  }
  if (machine?.dispatchState === 'loading') {
    const left = machine.boardingSecondsLeft
    return Number.isFinite(Number(left)) ? formatMmSs(left) : 'Loading'
  }
  if (machine?.dispatchState === 'unloading') {
    const sec = machine.unloadSeconds ?? machine.lastTurnoverSeconds
    return Number.isFinite(Number(sec)) ? formatMmSs(sec) : 'Unloading'
  }
  if (machine?.dispatchState === 'ready') return gateWords(machine)
  return style.detail
}

export function groupTag(entry, index = 0) {
  const size = entry?.partySize || 1
  if (entry?.queueCode) {
    const kind = size > 1 ? 'Group' : 'Solo'
    const name = entry.colorName ? `${entry.colorName} ${kind}` : kind
    return {
      code: entry.queueCode,
      label: `${entry.queueCode} · ${name}`,
      color: entry.color || null,
      tone: size > 1 ? 'waiting' : 'solo',
    }
  }
  if (size <= 1 && !entry?.groupTag) {
    return { code: null, tone: 'solo', label: 'Solo' }
  }
  const code = entry?.groupTag || `GP_${String(index + 1).padStart(2, '0')}`
  const tones = ['called', 'ready', 'waiting', 'solo']
  const tone = entry?.status === 'called' || entry?.calledAt
    ? 'called'
    : (entry?.status === 'ready' ? 'ready' : tones[Math.min(index, tones.length - 1)])
  return { code, label: code, tone }
}

export const GROUP_TAG_TONE = {
  called: { bg: 'rgba(229, 115, 115, 0.2)', border: '#e57373', text: '#ffcdd2' },
  ready: { bg: 'rgba(240, 162, 2, 0.18)', border: '#f0a202', text: '#ffe0a3' },
  waiting: { bg: 'rgba(76, 175, 80, 0.18)', border: '#4caf50', text: '#c8e6c9' },
  solo: { bg: 'rgba(255,255,255,0.06)', border: 'rgba(255,255,255,0.2)', text: '#cfd8dc' },
}

export function riderLabel(entry) {
  const size = entry?.partySize || 1
  const numbers = entry?.riderNumbers || []
  const head = numbers[0] != null ? `Rider #${String(numbers[0]).padStart(2, '0')}` : `Party`
  if (size <= 1) return `${head} (Solo)`
  return `${head} (Group ${size})`
}

export function partySizeLabel(entry) {
  const size = entry?.partySize || 1
  return size <= 1 ? '1 Rider' : `Party of ${size}`
}

export function waitCallLabel(entry) {
  if (entry?.calledAt || entry?.status === 'called') {
    const left = entry?.boardingSecondsLeft
    const gate = Number(entry?.gateOkCount)
    const size = entry?.partySize || 1
    const clock = Number.isFinite(Number(left)) ? `${formatMmSs(left)} left` : 'boarding'
    const gates = Number.isFinite(gate) ? ` (${gate} of ${size} ready to dispatch)` : ''
    return `Boarding · ${clock}${gates}`
  }
  const mins = entry?.estimatedWaitMinutes
  if (Number.isFinite(Number(mins))) return `Waiting · ~${Math.round(mins)} min`
  return 'Waiting'
}

export function assignedMachinesLabel(entry, machines = []) {
  if (Array.isArray(entry?.assignedMachines) && entry.assignedMachines.length) {
    return entry.assignedMachines.join(', ')
  }
  if (entry?.assignedInstanceId) {
    const m = machines.find((x) => x.instanceId === entry.assignedInstanceId)
    return m?.displayName || entry.assignedInstanceId
  }
  const pins = Array.isArray(entry?.pinnedInstanceIds) ? entry.pinnedInstanceIds : []
  if (pins.length && !entry?.calledAt && entry?.status !== 'called') {
    return pins.map((id) => {
      const match = machines.find((machine) => machine.instanceId === id)
      return match?.displayName || id
    }).join(', ')
  }
  if (entry?.calledAt) {
    const loading = machines.filter((m) => m.dispatchState === 'loading' || m.dispatchAssignedEntryId === entry.entryId)
    if (loading.length) return loading.map((m) => m.displayName || m.instanceId).join(', ')
  }
  return 'Auto-assign on Ready'
}

export function queueRowActions(entry, readyCount, readyInstanceIds = null) {
  const size = entry?.partySize || 1
  const called = Boolean(entry?.calledAt || entry?.status === 'called')
  if (called) {
    const gateOk = Number(entry?.gateOkCount)
    const readyToGo = Number.isFinite(gateOk) && gateOk >= size
    const actions = [
      { id: 'skip', label: 'Skip', variant: 'outlined', color: 'inherit' },
    ]
    actions.push({
      id: 'dispatch-group',
      label: partyActionLabel(entry, 'Dispatch'),
      variant: 'contained',
      color: 'primary',
      disabled: !readyToGo,
      reason: readyToGo ? '' : 'Every machine in the party has to be connected, released, and past its gate check',
      primary: true,
    })
    return actions
  }
  const pins = Array.isArray(entry?.pinnedInstanceIds) ? entry.pinnedInstanceIds : []
  const readySet = readyInstanceIds ? new Set(readyInstanceIds) : null
  const pinsReady = pins.length === size && (!readySet || pins.every((id) => readySet.has(id)))
  const canCall = pins.length ? pinsReady : readyCount >= size
  const waitingFor = pins.length && !pinsReady
    ? 'Waiting for the pinned machines'
    : `Waiting for ${size} ready machine${size === 1 ? '' : 's'}`
  return [
    {
      id: 'call-group',
      label: partyActionLabel(entry, 'Call'),
      variant: 'contained',
      color: 'primary',
      disabled: !canCall,
      reason: canCall ? '' : waitingFor,
      primary: true,
    },
    { id: 'edit-group', label: 'Edit Group', variant: 'outlined', color: 'inherit', secondary: true },
  ]
}

/** @deprecated prefer queueRowActions */
export function waitlistAction(entry, readyCount) {
  const actions = queueRowActions(entry, readyCount)
  const primary = actions.find((action) => action.primary) || actions[actions.length - 1]
  return { label: primary.label, kind: primary.id }
}

export function canOneTapDispatch(machine) {
  return machine?.dispatchState === 'loading' && machine?.gate?.sensedOk !== false
}

export function dispatchBadge(state) {
  const tile = fleetTileStyle(state)
  return { label: tile.label, color: state === 'ready' ? 'info' : state === 'closed' ? 'error' : 'success' }
}

export function formatCycleLeft(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds))) return null
  return formatMmSs(seconds)
}

export function formatTurnover(avgSeconds, targetSeconds) {
  const avg = formatTurnoverSeconds(avgSeconds)
  const target = formatTurnoverSeconds(targetSeconds)
  return `${avg} / Target ${target}`
}

export function gateLine(gate = {}) {
  return {
    height: gate.heightCheck === 'ok' || gate.heightCheck === 'OK' ? 'OK' : (gate.heightCheck || '—'),
    boundary: gate.boundaryCheck === 'ok' || gate.boundaryCheck === 'OK' ? 'OK' : (gate.boundaryCheck || '—'),
    latch: gate.safetyLatch === 'secure' || gate.safetyLatch === 'OK' || gate.safetyLatch === 'ok'
      ? 'Secure'
      : (gate.safetyLatch || '—'),
    sensedOk: gate.sensedOk !== false,
  }
}

function checkWord(value) {
  return String(value || 'unknown').trim().toLowerCase()
}

/** Party sitting on this machine, plus the other machines in the same dispatch. */
export function partyContext(machine, machines = [], waitlist = []) {
  if (!machine) return null
  const groupId = machine.groupDispatchId || ''
  const entryId = machine.assignedEntryId || ''
  if (!groupId && !entryId && !machine.queueCode) return null
  const siblings = machines.filter((item) => {
    if (groupId && item.groupDispatchId === groupId) return true
    if (!groupId && entryId && item.assignedEntryId === entryId) return true
    return false
  })
  if (!siblings.some((item) => item.instanceId === machine.instanceId)) siblings.push(machine)
  siblings.sort(compareMachines)
  const index = Math.max(0, siblings.findIndex((item) => item.instanceId === machine.instanceId))
  const entry = (waitlist || []).find((row) => (
    (entryId && row.entryId === entryId) || (groupId && row.groupDispatchId === groupId)
  ))
  const size = siblings.length
  const kind = size > 1 ? 'Group' : 'Solo'
  const colorName = String(machine.colorName || entry?.colorName || '').trim()
  const code = machine.queueCode || entry?.queueCode || 'Party'
  const title = colorName ? `${code} · ${colorName} ${kind}` : `${code} · ${kind}`
  const place = `Machine ${index + 1} of ${size}`
  return {
    queueCode: code,
    color: machine.color || entry?.color || '#1e88e5',
    colorName,
    partySize: size,
    kind,
    title,
    place,
    badge: size > 1 ? `${title} (${place})` : title,
    strip: `${title} · ${size > 1 ? `Party of ${size}` : '1 Rider'}`,
    entryId: entryId || entry?.entryId || '',
    siblings: siblings.map((item) => {
      const current = item.instanceId === machine.instanceId
      const stateLabel = machineTileStyle(item).label
      return {
        instanceId: item.instanceId,
        current,
        state: item.dispatchState || 'ready',
        label: current ? `${machineDisplayName(item)} · Current` : `${machineDisplayName(item)} · ${stateLabel}`,
      }
    }),
  }
}

export function showSafetyGate(machine) {
  const state = machine?.dispatchState
  return state === 'loading' || state === 'closed'
}

/** A rider is standing or riding. Stopped, none, and an empty ready machine are an empty deck. */
export function showDeckAvatar({ userStatus, dispatchState } = {}) {
  const raw = String(userStatus ?? '').trim().toUpperCase()
  const present = raw === '1' || raw === '2' || raw === '3'
    || raw === 'OPERATING' || raw === 'PRESENT' || raw === 'USER_PRESENT' || raw === 'FALL'
  if (present) return true
  if (dispatchState === 'loading' || dispatchState === 'in_cycle' || dispatchState === 'unloading') return true
  return false
}

/** A machine that sends no tracking has not passed it. */
function trackingRow(liveMachine, label) {
  const threshold = Number(liveMachine.lowConfidenceThreshold)
  const min = Number.isFinite(threshold) && threshold > 0 ? threshold : 0.33
  const raw = liveMachine.trackingConfidence
  const confidence = Number(raw)
  const name = label || `Tracking confidence ≥ ${min}`
  if (raw == null || !Number.isFinite(confidence)) return { id: 'tracking', label: name, detail: 'Not reported', ok: null }
  const ok = confidence >= min && liveMachine.trackingFresh !== false
  return { id: 'tracking', label: name, detail: ok ? confidence.toFixed(2) : `${confidence.toFixed(2)} too low`, ok }
}

/** SAFE-014 rows for an idle machine, in place of the empty VR position grid. */
export function idleGateChecklist(machine = {}, liveMachine = {}) {
  const gate = machine.gate || {}
  const latch = checkWord(gate.safetyLatch)
  const boundary = checkWord(gate.boundaryCheck)
  const linked = liveMachine.linkUp === true
  const latched = liveMachine.safetyLatched === true
    || machine.safetyLatched === true
    || liveMachine.treadmillState === 'SAFETY_STOP'
    || latch === 'fail'
    || latch === 'latched'
  const state = String(liveMachine.treadmillState || '')
  const startup = linked && state ? state !== 'STARTUP' : null
  // The last link report says whether it is latched. Without a link nobody knows.
  const latchOk = latched ? false : (linked || latch === 'ok' || latch === 'secure' ? true : null)
  const boundaryOk = boundary === 'ok' ? true : (boundary === 'fail' || boundary === 'outside' ? false : null)
  return [
    { id: 'startup', label: 'Startup Complete', detail: startup == null ? 'Not reported' : (startup ? 'Complete' : 'Not complete'), ok: startup },
    { id: 'latch', label: 'Safety Latch Clear', detail: latchOk == null ? 'Not reported' : (latchOk ? 'Clear' : 'Latched'), ok: latchOk },
    trackingRow(liveMachine, 'Tracking Confidence'),
    { id: 'boundary', label: 'Rider Boundary Clear', detail: boundaryOk == null ? 'Not reported' : (boundaryOk ? 'Clear' : 'Outside boundary'), ok: boundaryOk },
  ]
}

/** SAFE-014 rows for a machine the attendant opened from the queue. */
export function safetyGateRows(machine = {}, liveMachine = {}) {
  const gate = machine.gate || {}
  const height = checkWord(gate.heightCheck)
  const boundary = checkWord(gate.boundaryCheck)
  const latch = checkWord(gate.safetyLatch)
  const rows = [
    {
      id: 'height',
      label: 'Height inside model',
      detail: height === 'ok' ? 'Inside model' : (height === 'fail' || height === 'outside' ? 'Outside model' : 'Not reported'),
      ok: height === 'unknown' ? null : height === 'ok',
    },
    {
      id: 'boundary',
      label: 'Rider inside boundary',
      detail: boundary === 'ok' ? 'Inside boundary' : (boundary === 'fail' || boundary === 'outside' ? 'Outside boundary' : 'Not reported'),
      ok: boundary === 'unknown' ? null : boundary === 'ok',
    },
    trackingRow(liveMachine),
  ]
  if (latch && latch !== 'unknown' && latch !== 'ok' && latch !== 'secure') {
    rows.push({ id: 'latch', label: 'Safety latch', detail: 'Latched', ok: false })
  }
  return rows
}

export function gateNeedsAttendant(machine, liveMachine) {
  if (machine?.dispatchState !== 'loading' || !machine?.assignedEntryId) return false
  if (machine.gate?.sensedOk === false) return true
  return safetyGateRows(machine, liveMachine).some((row) => row.ok === false)
}
