/**
 * Front Desk journey helpers (FR-SW-UI-018): what to show for each Player on the day's grid, which
 * times are open, how each machine is doing, and where a walk-in goes. Plain functions so they are
 * tested without the page.
 */

export const HALF_HOUR_MS = 30 * 60 * 1000
/** Grid column width in ms for a venue booking increment (default 30 minutes). */
export function bookingSlotMs(incrementMinutes = 30) {
  const minutes = Number(incrementMinutes)
  return (Number.isFinite(minutes) && minutes >= 5 ? minutes : 30) * 60 * 1000
}
/** A link silent for longer than this is treated as an offline machine, not a passing drop. */
export const LINK_GRACE_MS = 15 * 60 * 1000

function overlaps(start, end, slotStart, slotEnd) {
  return Date.parse(start) < Date.parse(slotEnd) && Date.parse(end) > Date.parse(slotStart)
}

/** A no-show frees the machine, so it never holds time. */
const holdsMachine = (item) => item?.status !== 'no_show'

/** Session status from the grid itself, or from the venue's session list when a venue admin has it. */
function sessionStatusOf(reservation, sessions) {
  if (reservation?.sessionStatus) return reservation.sessionStatus
  const session = sessions.find((item) => item.reservationId && item.reservationId === reservation?.slotId)
  return session?.status || null
}

/**
 * Where a reservation is in the day: reserved, active (checked in), playing, finished, or no-show.
 * Playing and finished come from the session that carries the reservation.
 */
export function reservationState(reservation, sessions = [], context = {}) {
  if (reservation?.status === 'no_show') return { key: 'no_show', label: 'No-show' }
  const session = sessionStatusOf(reservation, sessions)
  const nowMs = Number.isFinite(context.nowMs) ? context.nowMs : null
  const link = context.machine?.link
  const operating = link?.sessionActive === true || link?.treadmillState === 'OPERATING'
  const start = Date.parse(reservation?.startTime || '')
  const end = Date.parse(reservation?.endTime || '')
  const coversNow = nowMs != null && start <= nowMs && end > nowMs
  const ended = nowMs != null && Number.isFinite(end) && nowMs >= end
  const sessionOver = Boolean(session) && session !== 'active'
  // A booking venue frees the machine at the scheduled end. A simulator session that is still
  // OPERATING after 11:30 does not keep the block Playing.
  if (ended || sessionOver) return { key: 'finished', label: 'Finished' }
  if (session === 'active' || (operating && coversNow)) return { key: 'playing', label: 'Playing' }
  switch (reservation?.status) {
    case 'checked_in': return { key: 'active', label: 'Checked in' }
    case 'booked': return { key: 'reserved', label: 'Booked' }
    default: return { key: '', label: '' }
  }
}

/** What the front desk sees for a Player: booked, checked in, playing, finished, or no-show. */
export function playerStatus(reservation, sessions = []) {
  return reservationState(reservation, sessions).label
}

/** How the booking was paid for, in a word or two, or '' when nothing was charged through Bandit. */
export function paymentLabel(payment) {
  if (!payment) return ''
  if (payment.status === 'credit') return 'Membership'
  if (payment.status === 'external') return 'Pay at desk'
  if (payment.status === 'card_on_file') return 'Card on file'
  const gross = Number(payment.gross)
  const collected = Number(payment.collectedNow) || 0
  if (!Number.isFinite(gross)) return ''
  if (gross === 0) return 'No charge'
  if (collected >= gross) return 'Paid'
  if (collected > 0) return 'Deposit paid'
  return 'Due at venue'
}

/** The group a booking belongs to and how many Players it seats, for the block's second line. */
export function partyLabels(reservation, reservations = [], groups = []) {
  const labels = []
  const group = reservation?.playGroupId && groups.find((item) => item.groupId === reservation.playGroupId)
  if (group?.name) labels.push(group.name)
  if (reservation?.groupBookingId) {
    const seats = reservations.filter((item) => holdsMachine(item) && item.groupBookingId === reservation.groupBookingId).length
    if (seats > 1) labels.push(`${seats}-Player Group`)
  }
  if (reservation?.source === 'walk_in') labels.push('Walk-in')
  return labels
}

function blockLabel(block) {
  if (block.type === 'lockout') return 'Locked out'
  if (block.type === 'internal') return 'Staff use'
  return 'Maintenance'
}

/**
 * The status dot and note beside a machine. `offline` means the rest of today cannot be booked on
 * it and its remaining bookings must move. Machines from a cloud that does not report the link
 * show nothing and stay bookable.
 */
/** Copy the venue machine's live link onto the grid row so both screens share one state. */
export function mergeLiveLink(machine, live) {
  if (!live) return machine
  const link = machine?.link || {}
  const treadmillState = live.treadmillState || link.treadmillState || null
  const sessionActive = live.sessionActive === true
    || link.sessionActive === true
    || live.playerSession?.active === true
    || treadmillState === 'OPERATING'
  return {
    ...machine,
    link: {
      ...link,
      linkUp: live.linkUp != null ? live.linkUp === true : link.linkUp,
      lastSeen: live.lastSeen || link.lastSeen || null,
      treadmillState: sessionActive && !treadmillState ? 'OPERATING' : treadmillState,
      safetyLatched: live.safetyLatched === true || link.safetyLatched === true,
      sessionActive,
    },
  }
}

export function machineHealth(machine, nowMs = Date.now()) {
  const link = machine?.link
  const blockNow = (machine?.blocks || []).find((block) => (
    Date.parse(block.startTime) <= nowMs && Date.parse(block.endTime) > nowMs
  ))
  if (blockNow) return { tone: 'offline', label: blockLabel(blockNow), note: blockNow.reason || '', offline: false }
  if (!link) return { tone: 'unknown', label: '', note: '', offline: false }
  if (link.linkUp) {
    if (link.treadmillState === 'FAILURE') return { tone: 'offline', label: 'Treadmill fault', note: 'Not bookable until it is cleared.', offline: true }
    if (link.safetyLatched || link.treadmillState === 'SAFETY_STOP') {
      return { tone: 'warning', label: 'SAFETY_STOP', note: 'Clear it before the next session.', offline: false }
    }
    if (link.treadmillState === 'SYSTEM_CALIBRATION') return { tone: 'warning', label: 'Calibrating', note: '', offline: false }
    if (link.treadmillState === 'OPERATING' || link.sessionActive) return { tone: 'online', label: 'OPERATING', note: '', offline: false }
    if (link.treadmillState === 'USER_STANDBY' || link.linkUp) return { tone: 'online', label: 'USER_STANDBY', note: '', offline: false }
    return { tone: 'online', label: 'USER_STANDBY', note: '', offline: false }
  }
  const lastSeen = Date.parse(link.lastSeen || '')
  if (Number.isFinite(lastSeen) && nowMs - lastSeen <= LINK_GRACE_MS) {
    return { tone: 'warning', label: 'Link down', note: 'Remote stop unavailable.', offline: false }
  }
  return { tone: 'offline', label: 'Offline', note: 'Link down. Remote stop unavailable.', offline: true }
}

/**
 * True when a booking for this half hour would be accepted: the cloud keeps the venue's turnover
 * free before and after every reservation, and a block holds the machine outright.
 */
export function cellOpen(machine, column, reservations = [], turnoverMinutes = 0) {
  const pad = (Number(turnoverMinutes) || 0) * 60 * 1000
  const start = Date.parse(column.startTime)
  const end = Date.parse(column.endTime)
  const reserved = reservations.some((item) => (
    holdsMachine(item)
    && item.resourceId === machine.instanceId
    && start < Date.parse(item.endTime) + pad
    && end + pad > Date.parse(item.startTime)
  ))
  if (reserved) return false
  return !(machine.blocks || []).some((block) => overlaps(block.startTime, block.endTime, column.startTime, column.endTime))
}

/**
 * The half hours a booking may start on, by machine: open, not started, and not on a machine that
 * is offline today.
 */
export function openCells(columns, machines, reservations, turnoverMinutes = 0, { nowMs = Date.now(), today = false } = {}) {
  const open = new Map()
  for (const machine of machines) {
    const offline = today && machineHealth(machine, nowMs).offline
    const indexes = new Set()
    columns.forEach((column, index) => {
      if (offline || Date.parse(column.startTime) < nowMs) return
      if (cellOpen(machine, column, reservations, turnoverMinutes)) indexes.add(index)
    })
    open.set(machine.instanceId, indexes)
  }
  return open
}

/** How many minutes can be booked from this grid cell on this machine, up to the venue cap. */
export function freeRunMinutes(openIndexes, index, cap = 120, incrementMinutes = 30) {
  const step = Number(incrementMinutes) > 0 ? Number(incrementMinutes) : 30
  let minutes = 0
  for (let cursor = index; openIndexes?.has(cursor) && minutes < cap; cursor += 1) minutes += step
  return minutes
}

/**
 * The load window before each booking. It stops where the previous booking's unload
 * buffer already covers the gap, and it never starts before the venue opens.
 */
export function preTurnoverBands(machineId, reservations, turnoverMinutes, openIso) {
  const pad = (Number(turnoverMinutes) || 0) * 60 * 1000
  if (!pad) return []
  const held = reservations
    .filter((item) => holdsMachine(item) && item.resourceId === machineId)
    .sort((left, right) => Date.parse(left.startTime) - Date.parse(right.startTime))
  const open = Date.parse(openIso || '')
  return held.flatMap((item, position) => {
    const start = Date.parse(item.startTime)
    const previous = held[position - 1]
    const previousPostEnd = previous ? Date.parse(previous.endTime) + pad : -Infinity
    const preStart = Math.max(start - pad, previousPostEnd, Number.isFinite(open) ? open : -Infinity)
    if (!(start > preStart)) return []
    return [{
      side: 'pre',
      startTime: new Date(preStart).toISOString(),
      endTime: new Date(start).toISOString(),
      minutes: Math.max(1, Math.round((start - preStart) / 60000)),
    }]
  })
}

/** Walk-ins still booked and not yet finished. These are the people the desk can place into a freed slot. */
export function waitingWalkIns(reservations = [], nowMs = Date.now()) {
  return reservations.filter((item) => (
    (item?.source === 'walk_in' || item?.walkIn === true || item?.bookingSource === 'walk_in')
    && item.status === 'booked'
    && Date.parse(item.endTime) > nowMs
  ))
}

const GROUP_COLORS = ['#ec407a', '#ab47bc', '#5c6bc0', '#26a69a', '#ffa726', '#42a5f5', '#8d6e63', '#66bb6a']

/** A stable color for every machine a group occupies, so the desk can see the party at a glance. */
export function groupColor(id) {
  const key = String(id || '')
  if (!key) return ''
  let hash = 0
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  return GROUP_COLORS[hash % GROUP_COLORS.length]
}

/** The hatched turnover after each booking on a machine, cut short by the next booking or closing. */
export function turnoverBuffers(machineId, reservations, turnoverMinutes, closeIso) {
  const pad = (Number(turnoverMinutes) || 0) * 60 * 1000
  if (!pad) return []
  const held = reservations
    .filter((item) => holdsMachine(item) && item.resourceId === machineId)
    .sort((left, right) => Date.parse(left.startTime) - Date.parse(right.startTime))
  const close = Date.parse(closeIso || '')
  return held.flatMap((item, position) => {
    const start = Date.parse(item.endTime)
    const next = held[position + 1] ? Date.parse(held[position + 1].startTime) : Infinity
    const end = Math.min(start + pad, next, Number.isFinite(close) ? close : Infinity)
    return end > start
      ? [{ startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString(), minutes: Math.round((end - start) / 60000) }]
      : []
  })
}

/**
 * A booking that cannot be played where it is: its machine is offline today, or a block covers it.
 * The desk moves the Player before they arrive.
 */
export function needsReassign(reservation, machine, { nowMs = Date.now(), today = false } = {}) {
  if (!machine || !holdsMachine(reservation) || reservation.status !== 'booked') return false
  if (Date.parse(reservation.endTime) <= nowMs) return false
  if ((machine.blocks || []).some((block) => overlaps(block.startTime, block.endTime, reservation.startTime, reservation.endTime))) return true
  return today && machineHealth(machine, nowMs).offline
}

/** Pixels per minute on the continuous reservations track. */
export const PX_PER_MIN = 4

export function compareMachineOrder(left, right) {
  return String(left?.displayName || left?.instanceId || '').localeCompare(
    String(right?.displayName || right?.instanceId || ''),
    undefined,
    { numeric: true, sensitivity: 'base' },
  ) || String(left?.instanceId || '').localeCompare(String(right?.instanceId || ''))
}

/**
 * Free stretches on one machine. A booking may start at the beginning of a gap.
 * The single turnover window sits after a booking, so the next start is the
 * previous end plus turnoverMinutes. A new booking must itself finish that same
 * window before the following reservation.
 */
export function openGaps(machine, reservations = [], turnoverMinutes = 0, {
  openMs,
  closeMs,
  nowMs = Date.now(),
  today = false,
  minMinutes = 30,
} = {}) {
  if (today && machineHealth(machine, nowMs).offline) return []
  const open = Number(openMs)
  const close = Number(closeMs)
  if (!Number.isFinite(open) || !Number.isFinite(close) || close <= open) return []
  const pad = Math.max(0, Number(turnoverMinutes) || 0) * 60 * 1000
  const held = (reservations || [])
    .filter((item) => holdsMachine(item) && item.resourceId === machine.instanceId)
    .map((item) => ({ start: Date.parse(item.startTime), end: Date.parse(item.endTime) }))
    .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end) && item.end > item.start)
    .sort((a, b) => a.start - b.start)
  const blocks = (machine.blocks || [])
    .map((block) => ({ start: Date.parse(block.startTime), end: Date.parse(block.endTime) }))
    .filter((block) => Number.isFinite(block.start) && Number.isFinite(block.end) && block.end > block.start)
    .sort((a, b) => a.start - b.start)
  const busy = [
    ...held.map((item) => ({ start: item.start, end: item.end + pad })),
    ...blocks,
  ].sort((a, b) => a.start - b.start)
  const merged = []
  for (const span of busy) {
    const last = merged[merged.length - 1]
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end)
    else merged.push({ start: span.start, end: span.end })
  }
  const nowFloor = today ? Math.min(close, snapUpMs(Math.max(open, nowMs), 5)) : open
  const gaps = []
  const pushGap = (regionStart, regionEnd) => {
    const trackStart = Math.max(regionStart, open)
    const regionClose = Math.min(regionEnd, close)
    if (!(regionClose > trackStart)) return
    const bookableStart = Math.max(trackStart, nowFloor)
    if (!(regionClose > bookableStart)) return
    const nextHeld = held.find((item) => item.start >= bookableStart)
    const nextBlock = blocks.find((block) => block.start >= bookableStart)
    let latestEnd = close
    if (nextHeld) latestEnd = Math.min(latestEnd, nextHeld.start - pad)
    if (nextBlock) latestEnd = Math.min(latestEnd, nextBlock.start)
    const minutes = Math.floor((latestEnd - bookableStart) / 60000)
    if (minutes < minMinutes) return
    gaps.push({
      startTime: new Date(bookableStart).toISOString(),
      trackStart: new Date(trackStart).toISOString(),
      endTime: new Date(regionClose).toISOString(),
      bookableMinutes: minutes,
    })
  }
  let cursor = open
  for (const span of merged) {
    if (span.end <= cursor) continue
    if (span.start > cursor) pushGap(cursor, span.start)
    cursor = Math.max(cursor, span.end)
  }
  if (cursor < close) pushGap(cursor, close)
  return gaps
}

/** Round up to the next step. A time already on the step stays put. */
export function snapUpMs(ms, stepMinutes = 5) {
  const step = Math.max(1, Number(stepMinutes) || 5) * 60000
  if (!Number.isFinite(ms)) return ms
  return Math.ceil(ms / step) * step
}

/**
 * A bookable start inside a gap, snapped to `stepMinutes`. Empty when a
 * minimum-length booking would not finish before the next reservation.
 */
export function snapInGap(gap, ms, stepMinutes = 5, minMinutes = 30) {
  const start = Date.parse(gap?.startTime || '')
  const latest = start + Math.max(0, ((Number(gap?.bookableMinutes) || 0) - (Number(minMinutes) || 0)) * 60000)
  if (!Number.isFinite(start) || !Number.isFinite(ms) || latest < start) return ''
  const step = Math.max(1, Number(stepMinutes) || 5) * 60000
  let snapped = Math.round(ms / step) * step
  if (snapped < start) snapped = snapUpMs(start, stepMinutes)
  if (snapped > latest) snapped = Math.floor(latest / step) * step
  if (snapped < start || snapped > latest) return ''
  return new Date(snapped).toISOString()
}

/** The first instant of a gap, then every later step that still fits a booking. */
export function openMarkers(gaps = [], stepMinutes = 30, minMinutes = 30, spacingMinutes = 0) {
  const spacing = Math.max(0, Number(spacingMinutes) || 0) * 60000
  const step = Math.max(1, Number(stepMinutes) || 30) * 60000
  const need = Math.max(1, Number(minMinutes) || 30) * 60000
  const found = []
  for (const gap of gaps) {
    const start = Date.parse(gap.startTime)
    const latest = start + Math.max(0, (Number(gap.bookableMinutes) || 0) * 60000 - need)
    if (!Number.isFinite(start) || latest < start) continue
    found.push(start)
    let cursor = Math.ceil((start + 1) / step) * step
    // A marker drawn over its neighbour cannot be clicked. The time can still be chosen in the drawer.
    while (cursor - start < spacing) cursor += step
    for (; cursor <= latest && found.length < 48; cursor += step) found.push(cursor)
  }
  return [...new Set(found)].sort((a, b) => a - b).map((ms) => new Date(ms).toISOString())
}

/** Start instants inside the free gaps, always including each gap's first minute. */
export function startChoices(gaps = [], stepMinutes = 5, minMinutes = 30) {
  const step = Math.max(1, Number(stepMinutes) || 5) * 60 * 1000
  const need = Math.max(1, Number(minMinutes) || 30) * 60 * 1000
  const found = []
  for (const gap of gaps) {
    const start = Date.parse(gap.startTime)
    const latest = start + Math.max(0, (Number(gap.bookableMinutes) || 0) * 60000 - need)
    if (!Number.isFinite(start) || latest < start) continue
    found.push(start)
    let cursor = Math.ceil((start + 1) / step) * step
    for (; cursor <= latest && found.length < 240; cursor += step) found.push(cursor)
  }
  return [...new Set(found)].sort((a, b) => a - b).map((ms) => new Date(ms).toISOString())
}

/** The earliest minute a walk-in can start today. */
/**
 * The earliest start where `count` machines can each take a full booking, after the turnover window.
 * One player uses the next open machine. A group walk-in uses the next start that has one machine per player.
 */
export function walkInPlan(machines, reservations, turnoverMinutes, bounds, count = 1) {
  const need = Math.max(1, Math.min(6, Number(count) || 1))
  const minMinutes = Number(bounds?.minMinutes) > 0 ? Number(bounds.minMinutes) : 30
  const rows = (machines || []).map((machine) => ({
    machine,
    gaps: openGaps(machine, reservations, turnoverMinutes, bounds),
  }))
  const starts = [...new Set(rows.flatMap((row) => row.gaps.map((gap) => Date.parse(gap.startTime))))]
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b)
  for (const start of starts) {
    const free = []
    for (const row of rows) {
      const gap = row.gaps.find((item) => {
        const open = Date.parse(item.startTime)
        const close = Date.parse(item.endTime)
        if (!(open <= start && start < close)) return false
        const left = (Number(item.bookableMinutes) || 0) - Math.round((start - open) / 60000)
        return left >= minMinutes
      })
      if (!gap) continue
      free.push({
        machineId: row.machine.instanceId,
        machineName: row.machine.displayName || row.machine.instanceId,
        bookableMinutes: (Number(gap.bookableMinutes) || 0) - Math.round((start - Date.parse(gap.startTime)) / 60000),
      })
      if (free.length === need) break
    }
    if (free.length >= need) {
      return { startTime: new Date(start).toISOString(), machines: free.slice(0, need) }
    }
  }
  return null
}

export function nextOpenMoment(machines, reservations, turnoverMinutes, bounds) {
  let best = null
  for (const machine of machines || []) {
    const gaps = openGaps(machine, reservations, turnoverMinutes, bounds)
    const first = gaps[0]
    if (!first) continue
    if (!best || Date.parse(first.startTime) < Date.parse(best.startTime)) {
      best = {
        machineId: machine.instanceId,
        machineName: machine.displayName || machine.instanceId,
        startTime: first.startTime,
        bookableMinutes: first.bookableMinutes,
      }
    }
  }
  return best
}

/**
 * The earliest open half hour that has not started, on any machine, or null. A walk-in goes
 * there; the cloud refuses a booking for a slot that has already started.
 */
export function nextOpenSlot(columns, machines, reservations, now = Date.now(), { turnoverMinutes = 0, today = false } = {}) {
  const open = openCells(columns, machines, reservations, turnoverMinutes, { nowMs: now, today })
  for (const [index, column] of columns.entries()) {
    const machine = machines.find((entry) => open.get(entry.instanceId)?.has(index))
    if (machine) return { machineId: machine.instanceId, machineName: machine.displayName || machine.instanceId, ...column }
  }
  return null
}

/** The pass string to send: a `bandit-pass:` URI or the raw token, with whitespace removed. */
export function passPayload(raw) {
  const compact = String(raw || '').replace(/\s+/g, '')
  const at = compact.toLowerCase().indexOf('bandit-pass:')
  return at >= 0 ? compact.slice(at) : compact
}

function passToken(raw) {
  const payload = passPayload(raw)
  return payload.toLowerCase().startsWith('bandit-pass:') ? payload.slice('bandit-pass:'.length) : payload
}

/** A Player's pass as the camera reads it, or its code typed in. Anything else is not sent. */
export function isPassCode(text) {
  return /^[A-Za-z0-9_-]{20,128}$/.test(passToken(text))
}

/** Front-desk copy for a failed scan. The raw API sentence is not shown. */
export function passFailureMessage(code, { machineName = '' } = {}) {
  switch (code) {
    case 'SESSION_PASS_EXPIRED':
      return 'Pass expired (60s limit) — ask player to refresh pass on phone.'
    case 'SESSION_PASS_DEVICE':
      return machineName
        ? `Wrong machine — this pass is assigned to ${machineName}.`
        : 'Wrong machine — this pass is assigned to a different machine.'
    case 'SESSION_PASS_USED':
      return 'This pass was already used. Ask the player to refresh it on their phone.'
    case 'SESSION_PASS_NOT_FOUND':
      return 'Pass not recognized. Ask the player to open their pass and try again.'
    case 'SESSION_PASS_VENUE':
      return 'This pass is for another venue.'
    case 'SESSION_PASS_PLAYER':
      return 'This pass belongs to a different player.'
    case 'SESSION_PASS_NOT_OPEN':
      return 'Too early — this pass opens just before the booked time. Staff can check the player in on the booking.'
    case 'CHECK_IN_NOT_OPEN':
      return 'Too early — check-in opens on the day of the booking.'
    case 'CLOUD_UNAVAILABLE':
      return 'The cloud cannot be reached. Try again in a moment.'
    default:
      return 'Could not check in this pass. Ask the player to refresh it and try again.'
  }
}

function ageYears(dateOfBirth, nowMs = Date.now()) {
  const born = Date.parse(`${dateOfBirth}T00:00:00Z`)
  if (!Number.isFinite(born)) return null
  const age = new Date(nowMs).getUTCFullYear() - new Date(born).getUTCFullYear()
  const beforeBirthday = new Date(nowMs).toISOString().slice(5, 10) < String(dateOfBirth).slice(5)
  return beforeBirthday ? age - 1 : age
}

/** Every search row has a badge. A waiver we cannot confirm is Needs Waiver. */
export function waiverBadge(person) {
  if (!person) return { ok: false, label: 'Needs Waiver' }
  const status = String(person.waiverStatus || person.waiver?.status || '')
  const age = ageYears(person.dateOfBirth)
  const guardianOk = Boolean(person.guardianAuthorization || person.guardianApproved || person.guardianId)
  if ((age != null && age < 18 && !guardianOk) || (/guardian/i.test(status) && !guardianOk)) {
    return { ok: false, label: 'Guardian Required' }
  }
  if (person.waiverSigned === true || person.waiverVersion || /valid|signed|current/i.test(status)) {
    return { ok: true, label: 'Waiver Valid' }
  }
  return { ok: false, label: 'Needs Waiver' }
}

/** Eligible to Play, or Action Needed with every reason the cloud returned. */
export function playReadinessText(body) {
  if (!body) return ''
  if (body.badge === 'Eligible to Play') return 'Eligible to Play'
  if (body.badge === 'Action Needed' || body.eligible === false) {
    const reasons = Array.isArray(body.reasons) ? body.reasons.filter(Boolean) : []
    const detail = reasons.length ? reasons.join('; ') : formatNotReady(body.failureMessage)
    return `Action Needed: ${detail}`
  }
  if (body.eligible === true) return 'Eligible to Play'
  return ''
}

/** The desk phrase for a session-start or prep refusal. */
export function formatNotReady(message) {
  const text = String(message || '')
  const parts = []
  if (/waiver/i.test(text)) parts.push('Waiver unsigned')
  if (/guardian/i.test(text)) parts.push('Guardian consent required')
  if (/missing height/i.test(text)) parts.push('Height missing')
  else if (/height is outside|outside this model/i.test(text)) parts.push('Height is outside the limit')
  if (/missing weight/i.test(text)) parts.push('Weight missing')
  else if (/weight is above/i.test(text)) parts.push('Weight is above the limit')
  if (/date of birth/i.test(text)) parts.push('Date of birth missing')
  if (/under the minimum age/i.test(text)) parts.push('Under the minimum age')
  if (!parts.length && text) return text
  return [...new Set(parts)].join(' / ') || 'see the Player record'
}

/** Checked-in guests who still cannot start. Height, weight, date of birth, and a current waiver. */
export function deskReadiness(user, reservation) {
  const reasons = []
  if (user) {
    const waiver = waiverBadge(user)
    if (!waiver.ok) reasons.push(waiver.label === 'Guardian Required' ? 'Guardian consent required' : 'Waiver unsigned')
    const height = Number(user.safetyProfile?.heightCm)
    if (!(height > 0)) reasons.push('Height missing')
    else if (height < 150 || height > 200) reasons.push('Height is outside the limit')
    if (!(Number(user.safetyProfile?.weightKg) > 0)) reasons.push('Weight missing')
    if (!user.dateOfBirth) reasons.push('Date of birth missing')
  }
  if (!reasons.length && reservation?.eligibilityFailure) {
    const formatted = formatNotReady(reservation.eligibilityFailure)
    if (formatted && formatted !== 'see the Player record') reasons.push(formatted)
  }
  const unique = [...new Set(reasons)]
  if (!unique.length) return { eligible: true, label: 'Eligible to play' }
  return { eligible: false, label: `Not ready to play: ${unique.join(' / ')}` }
}

/** Enough of an email or phone to tell two players with the same name apart. */
export function playerHint(person) {
  const email = String(person?.email || '')
  const at = email.indexOf('@')
  if (at > 0) return `${email.slice(0, Math.min(2, at))}***${email.slice(at)}`
  const digits = String(person?.phone || '').replace(/\D/g, '')
  if (digits.length >= 4) return `•••${digits.slice(-4)}`
  return ''
}

/** YYYY-MM-DD for today in the venue's time zone, or the browser's when the zone is not known. */
export function venueToday(timezone, nowMs = Date.now()) {
  try {
    return new Date(nowMs).toLocaleDateString('en-CA', { timeZone: timezone || undefined })
  } catch {
    return new Date(nowMs).toLocaleDateString('en-CA')
  }
}

/** The calendar day `days` after a YYYY-MM-DD date. */
export function addDays(dateKey, days) {
  const [year, month, day] = String(dateKey).split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return shifted.toISOString().slice(0, 10)
}

/** The zone's short name on that day, such as CST or CDT, or '' when the browser has none. */
export function zoneAbbreviation(timezone, dateKey) {
  if (!timezone) return ''
  try {
    const noon = new Date(`${dateKey}T12:00:00Z`)
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'short' }).formatToParts(noon)
    return parts.find((part) => part.type === 'timeZoneName')?.value || ''
  } catch {
    return ''
  }
}

/** How many more minutes a booking can run before the machine is needed again, or the venue closes. */
export function extendRoom(item, machine, reservations = [], turnoverMinutes = 0, closeIso = '') {
  const end = Date.parse(item?.endTime || '')
  if (!Number.isFinite(end)) return 0
  const limits = [Date.parse(closeIso || '')]
  for (const other of reservations) {
    if (other.slotId === item.slotId || other.resourceId !== item.resourceId) continue
    if (other.status !== 'booked' && other.status !== 'checked_in') continue
    const start = Date.parse(other.startTime || '')
    if (start >= end) limits.push(start - turnoverMinutes * 60_000)
  }
  for (const block of machine?.blocks || []) {
    const start = Date.parse(block.startTime || '')
    if (Date.parse(block.endTime || '') > end) limits.push(Math.max(start, end))
  }
  const until = Math.min(...limits.filter(Number.isFinite))
  return Number.isFinite(until) ? Math.max(0, Math.floor((until - end) / 60_000)) : 0
}

/** The lengths offered for an extension: the venue's booking step, up to an hour, that still fit. */
export function extendChoices(room, increment = 15) {
  const step = Number(increment) > 0 ? Number(increment) : 15
  return [...new Set([15, step, step * 2, 60])].filter((minutes) => minutes <= 60 && minutes <= room).sort((a, b) => a - b)
}
