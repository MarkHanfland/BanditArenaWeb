/**
 * Front Desk journey helpers (FR-SW-UI-018): what to show for each Player on the day's grid, which
 * times are open, how each machine is doing, and where a walk-in goes. Plain functions so they are
 * tested without the page.
 */

export const HALF_HOUR_MS = 30 * 60 * 1000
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
export function reservationState(reservation, sessions = []) {
  const session = sessionStatusOf(reservation, sessions)
  if (session === 'active') return { key: 'playing', label: 'Playing' }
  if (session) return { key: 'finished', label: 'Finished' }
  switch (reservation?.status) {
    case 'checked_in': return { key: 'active', label: 'Checked in' }
    case 'no_show': return { key: 'no_show', label: 'No-show' }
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
export function machineHealth(machine, nowMs = Date.now()) {
  const link = machine?.link
  const blockNow = (machine?.blocks || []).find((block) => (
    Date.parse(block.startTime) <= nowMs && Date.parse(block.endTime) > nowMs
  ))
  if (blockNow) return { tone: 'offline', label: blockLabel(blockNow), note: blockNow.reason || '', offline: false }
  if (!link) return { tone: 'unknown', label: '', note: '', offline: false }
  if (link.linkUp) {
    if (link.treadmillState === 'FAILURE') return { tone: 'offline', label: 'Treadmill fault', note: 'Not bookable until it is cleared.', offline: true }
    if (link.safetyLatched) return { tone: 'warning', label: 'Safety stop latched', note: 'Clear it before the next session.', offline: false }
    if (link.treadmillState === 'SYSTEM_CALIBRATION') return { tone: 'warning', label: 'Calibrating', note: '', offline: false }
    if (link.sessionActive) return { tone: 'online', label: 'In session', note: '', offline: false }
    return { tone: 'online', label: 'Online', note: '', offline: false }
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

/** How many minutes can be booked from this half hour on this machine, up to two hours. */
export function freeRunMinutes(openIndexes, index, cap = 120) {
  let minutes = 0
  for (let cursor = index; openIndexes?.has(cursor) && minutes < cap; cursor += 1) minutes += 30
  return minutes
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

const PASS_CODE = /^(bandit-pass:)?[A-Za-z0-9_-]{43}$/

/** A Player's pass as the camera reads it, or its code typed in. Anything else is not sent. */
export function isPassCode(text) {
  return PASS_CODE.test(String(text || '').trim())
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
