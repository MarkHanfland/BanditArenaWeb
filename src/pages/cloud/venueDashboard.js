/**
 * Venue home (FR-SW-UI-018): every machine at the venue, who is on it, and what is booked today.
 * Plain functions so the board can be tested without the page.
 */

import { groupColor, waitingWalkIns } from './frontDesk.js'

const ATTENTION = new Set(['stale', 'degraded', 'unhealthy', 'identity_mismatch', 'revoked'])

export function venueCalendarDate(now, timeZone) {
  const zone = safeZone(timeZone)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function formatVenueTime(iso, timeZone) {
  const ms = Date.parse(iso || '')
  if (!Number.isFinite(ms)) return ''
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: safeZone(timeZone),
  }).format(new Date(ms))
}

export function venueZoneLabel(timeZone, now) {
  const zone = safeZone(timeZone)
  const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' })
    .formatToParts(now)
    .find((part) => part.type === 'timeZoneName')?.value
  return name ? `${zone} (${name})` : zone
}

export function hoursLine(availability, timeZone) {
  if (!availability) return ''
  const zone = timeZone || availability.timezone
  if (availability.closed === 'holiday') return 'Closed today for a holiday'
  if (availability.closed === 'hours') return 'Closed today'
  if (availability.open && availability.close) {
    return `Open ${formatVenueTime(availability.open, zone)} – ${formatVenueTime(availability.close, zone)}`
  }
  return ''
}

export function healthLabel(healthState) {
  switch (healthState) {
    case 'healthy': return 'Cloud reports healthy'
    case 'stale': return 'Cloud has not heard from this machine lately'
    case 'degraded': return 'Cloud reports a problem'
    case 'unhealthy': return 'A safety-critical service has failed'
    case 'identity_mismatch': return 'The machine identity does not match its record'
    case 'revoked': return 'This machine is revoked'
    default: return 'Cloud has not reported health'
  }
}

/** A session-scoped service is stopped between sessions without having failed. */
export function serviceLabel(service) {
  if (service?.failed) return 'failed'
  if (service?.running) return 'running'
  if (service?.lifecycle === 'session') return 'starts with a session'
  return 'stopped'
}

/**
 * Remote actions offered on a service row. A session-scoped service that is stopped between
 * sessions is started by the session, not by staff.
 */
export function serviceActions(service) {
  if (service?.running) return ['service-restart', 'service-stop']
  if (service?.lifecycle === 'session' && !service?.failed) return []
  return ['service-start']
}

/** Stopping a safety-critical service takes the machine out of supervised operation. */
export function stopNeedsConfirm(service) {
  return service?.safetyCritical === true
}

const COMMAND_NAMES = {
  'safety-stop': 'Safety stop',
  'safety-start': 'Safety start',
  'service-start': 'Start',
  'service-stop': 'Stop',
  'service-restart': 'Restart',
  'config-patch': 'Configuration change',
  'session-start': 'Start session',
  'session-end': 'End session',
  'session-pause': 'Pause session',
  'session-resume': 'Resume session',
  'session-title': 'Switch title',
}

/** One line for a remote command and what the machine did with it. */
export function commandLabel(command) {
  const name = COMMAND_NAMES[command?.type] || String(command?.type || 'Command')
  const what = command?.serviceName ? `${name} ${command.serviceName}` : name
  switch (command?.status) {
    case 'applied': return { text: `${what} · applied`, color: 'success' }
    case 'refused': return { text: `${what} · refused${command.detail ? `: ${command.detail}` : ''}`, color: 'error' }
    case 'expired': return { text: `${what} · expired before the machine picked it up`, color: 'warning' }
    default: return { text: `${what} · waiting for the machine`, color: 'info' }
  }
}

export function heardFromLabel(iso, now, timeZone) {
  const ms = Date.parse(iso || '')
  if (!Number.isFinite(ms)) return ''
  const minutes = Math.max(0, Math.round((now.getTime() - ms) / 60000))
  if (minutes < 2) return 'Heard from just now'
  if (minutes < 60) return `Heard from ${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 36) return `Heard from ${hours} h ago`
  return `Heard from ${formatVenueTime(iso, timeZone)}`
}

/** Seconds since lastSeen; null when unknown. */
export function secondsSinceSeen(iso, now) {
  const ms = Date.parse(iso || '')
  if (!Number.isFinite(ms)) return null
  return Math.max(0, Math.round((now.getTime() - ms) / 1000))
}

/**
 * Live machine status pill for the booking venue dashboard (FR-SW-UI-018 / UI-022).
 * @returns {{ key: string, label: string, tone: 'success'|'error'|'warning'|'info'|'default', detail: string, remoteStopAvailable: boolean }}
 */
export function machineLiveStatus(machine = {}, live = {}, now = new Date()) {
  const lastSeen = live.lastSeen || machine.lastSeen
  const ageSec = secondsSinceSeen(lastSeen, now)
  const linkKnown = live.linkUp != null || live.link?.linkUp != null || machine.linkUp != null
  const linkUp = live.linkUp === true || live.link?.linkUp === true || machine.linkUp === true
  const linkDown = linkKnown && !linkUp
  const state = live.treadmillState || live.link?.treadmillState || machine.treadmillState || null
  const safetyLatched = live.safetyLatched === true || state === 'SAFETY_STOP'
  const reportedSession = live.playerSession && typeof live.playerSession === 'object'
    ? live.playerSession
    : (machine.playerSession && typeof machine.playerSession === 'object' ? machine.playerSession : null)
  const sessionServices = (live.services || machine.services || []).filter((service) => service?.lifecycle === 'session')
  const sessionServicesDown = sessionServices.length > 0
    && !sessionServices.some((service) => service.running === true && service.hasHeartbeat === true)
  const sessionOpen = !sessionServicesDown && (reportedSession
    ? reportedSession.active === true
    : live.sessionActive === true)
  // A moving belt is operating whoever is on it, so it always has a stop (FR-SW-UI-007).
  const operating = state === 'OPERATING' || sessionOpen
  const paused = operating && state !== 'OPERATING' && (live.paused === true || machine.paused === true)
  const flagged = Boolean(machine.staffFlag || live.staffFlag)
  if (machine.registrationPending || machine.status === 'pending_registration') {
    return {
      key: 'pending_registration',
      label: 'Pending registration',
      tone: 'warning',
      detail: 'Waiting for the treadmill to register',
      remoteStopAvailable: false,
      flagged,
    }
  }
  const groupLabel = machine.groupBookingId || live.groupSessionId
    ? `Group #${String(machine.groupBookingId || live.groupSessionId).replace(/^group-?/i, 'G-')}`
    : ''

  if (safetyLatched) {
    return {
      key: 'safety_stop',
      label: 'SAFETY_STOP',
      tone: 'error',
      detail: [live.safetyReason || machine.safetyReason || 'Safety stop latched', groupLabel].filter(Boolean).join(' · '),
      remoteStopAvailable: false,
      flagged,
    }
  }
  if (operating && !linkDown) {
    return {
      key: 'operating',
      label: paused ? 'PAUSED' : 'OPERATING',
      tone: paused ? 'warning' : 'success',
      detail: live.playerName || machine.playerName || '',
      remoteStopAvailable: true,
      paused,
      flagged,
    }
  }
  // Nobody can tell from here whether the belt still moves, so staff are sent to the machine.
  const lastRunning = operating ? 'It was running. Stop it at the machine' : ''
  if (linkDown || (ageSec != null && ageSec > 90 && !linkUp)) {
    if (ageSec == null || ageSec > 15 * 60) {
      const when = lastSeen ? formatVenueTime(lastSeen, machine.timezone) : ''
      return {
        key: 'offline',
        label: 'Offline',
        tone: 'error',
        wasRunning: operating,
        detail: [
          lastRunning,
          ageSec == null ? 'No ping' : `No ping (>${Math.max(15, Math.round(ageSec / 60))}m)`,
          when,
          flagged ? 'Booking flagged' : '',
        ].filter(Boolean).join(' · '),
        remoteStopAvailable: false,
        flagged,
      }
    }
    return {
      key: 'link_down',
      label: 'Link down',
      tone: 'warning',
      wasRunning: operating,
      detail: `${lastRunning || 'Remote stop unavailable'} · No ping (${ageSec}s)`,
      remoteStopAvailable: false,
      flagged,
    }
  }
  return {
    key: 'standby',
    label: 'USER_STANDBY',
    tone: 'info',
    detail: 'Ready',
    remoteStopAvailable: false,
    flagged,
  }
}

/**
 * Home console status. A missing link is offline: do not invent USER_STANDBY.
 */
export function homeMachineStatus(machine, live) {
  const payload = live || {}
  const reported = payload.linkUp ?? payload.link?.linkUp ?? machine?.linkUp
  const known = reported == null ? { ...payload, linkUp: false } : payload
  return machineLiveStatus(machine || {}, known)
}

/** Whether a title is on the household's treadmill. Unknown is never shown as ready (FR-SW-UI-022). */
export function readyStatus(item) {
  if (!item?.mediaId) return { ready: false, label: 'No title selected' }
  const count = Number(item.deviceCount) || 0
  const staged = Number(item.stagedDeviceCount) || 0
  if (item.installStatus === 'ready' || (!item.installStatus && count > 0 && staged >= count)) return { ready: true, label: 'Ready • Verified' }
  if (item.installStatus === 'staging') return { ready: false, label: 'Installing' }
  if (item.installStatus === 'not_installed' || (count > 0 && staged === 0)) return { ready: false, label: 'Not installed' }
  if (count > 0) return { ready: false, label: `On ${staged} of ${count} treadmills` }
  return { ready: false, label: 'Install status not reported' }
}

function safeZone(timeZone) {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: timeZone || 'UTC' }).format(new Date())
    return timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

function overlapsNow(start, end, nowMs) {
  const open = Date.parse(start || '')
  const close = Date.parse(end || '')
  return Number.isFinite(open) && Number.isFinite(close) && open <= nowMs && close > nowMs
}

/** The Player list gives the name; a role that may not read it gets the name with the booking. */
function bookedName(users, item) {
  return playerName(users, item?.userId) || item?.playerName || ''
}

function playerName(users, userId) {
  if (!userId) return ''
  return users.find((user) => user.userId === userId)?.name || ''
}

export function checkInLabel(status) {
  if (status === 'checked_in') return 'Checked in'
  if (status === 'booked') return 'Booked, not checked in'
  if (status === 'no_show') return 'No-show'
  return 'No booking'
}

const SESSION_REPORT_LAG_MS = 60 * 1000
const EARLY_START_MS = 30 * 60 * 1000

/**
 * The machine is linked and says nobody is playing. Its published state wins over an open session
 * record (FR-SW-UI-018), except just after a start, before its next report arrives.
 */
export function machineReportsIdle(machine, session, nowMs) {
  if (machine?.linkUp !== true || !machine.treadmillState || machine.treadmillState === 'OPERATING') return false
  if (machine.safetyLatched === true || machine.treadmillState === 'SAFETY_STOP') return false
  const active = machine.playerSession ? machine.playerSession.active : machine.sessionActive
  if (active !== false) return false
  return nowMs - Date.parse(session?.startTime || '') > SESSION_REPORT_LAG_MS
}

/** Start Session is offered when the belt is ready and the booked player is checked in. */
export function canStartSession(card, status) {
  return status?.key === 'standby' && card?.checkInStatus === 'checked_in' && Boolean(card?.playerUserId)
}

function mediaTitle(catalog, mediaId, titleName) {
  if (titleName) return String(titleName)
  if (!mediaId) return ''
  const item = (catalog || []).find((row) => row.mediaId === mediaId || row.id === mediaId)
  return item?.title || item?.name || ''
}

function namedGroup(groups, ...ids) {
  const id = ids.find(Boolean)
  if (!id) return ''
  const group = (groups || []).find((row) => row.groupId === id || row.id === id)
  return group?.name || group?.label || ''
}

export function productShort(productId) {
  const id = String(productId || '').toLowerCase()
  if (id.includes('frontier')) return 'Frontier'
  if (id.includes('pro')) return 'Pro'
  if (id.includes('core')) return 'Core'
  return ''
}

export function formatClock(seconds) {
  const n = Math.max(0, Math.round(Number(seconds) || 0))
  const m = Math.floor(n / 60)
  const s = n % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** "3m 20s" for the turnover KPI. */
export function formatTurnoverLabel(seconds) {
  const n = Math.max(0, Math.round(Number(seconds) || 0))
  const m = Math.floor(n / 60)
  const s = n % 60
  return `${m}m ${String(s).padStart(2, '0')}s`
}

export function cardPresentation(card, status) {
  const key = status?.key || card?.liveStatus?.key
  // A stop or a lost link is shown even while a session is open, with its reason.
  if (key === 'safety_stop' || key === 'offline' || key === 'link_down' || key === 'pending_registration') return key
  if (key === 'operating' || card?.activity === 'playing') return 'operating'
  if (card?.turnover?.phase) return 'turnover'
  return 'idle'
}

/** Shown while a machine has sent no sensed checks. It runs its own gate before the belt moves (SAFE-014). */
export const GATE_AT_START = 'Gate checked at start'

/** What is known about a machine's safety gate: ok is true, false, or null when it has not reported. */
export function gateStatus(machine) {
  if (machine?.safetyLatched) return { ok: false, reason: machine.safetyReason || 'Safety stop latched' }
  const gate = machine?.dispatchGate
  if (gate && (gate.ok === false || gate.pass === false || gate.sensedOk === false)) {
    return { ok: false, reason: gate.reason || gate.message || gate.detail || 'Gate check failed' }
  }
  const sensed = gate && (gate.ok === true || gate.pass === true
    || [gate.heightCheck, gate.boundaryCheck, gate.safetyLatch].some((check) => check && check !== 'unknown'))
  return sensed ? { ok: true, reason: 'Gate OK' } : { ok: null, reason: GATE_AT_START }
}

/** The target in seconds. A venue may set no turnover at all, which is 0 and not the default. */
function turnoverTarget(value) {
  const seconds = Number(value)
  return value != null && value !== '' && Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds) : 300
}

function arrivalEligibility(reservation, user) {
  const failure = String(reservation?.eligibilityFailure || '')
  if (/waiver/i.test(failure) || user?.waiverSigned === false) return { ok: false, label: 'Not ready: Waiver unsigned' }
  if (/guardian/i.test(failure)) return { ok: false, label: 'Not ready: Guardian consent' }
  if (/height/i.test(failure)) return { ok: false, label: 'Not ready: Height missing' }
  if (failure) return { ok: false, label: 'Not ready' }
  return { ok: true, label: 'Eligible' }
}

/** Measured turnovers only. The schedule says what was planned, not what happened. */
function averageTurnoverSeconds(machines) {
  const samples = (machines || [])
    .map((machine) => machine.lastTurnoverSeconds)
    .filter((seconds) => seconds != null && Number.isFinite(Number(seconds)) && Number(seconds) >= 0)
    .map(Number)
  if (!samples.length) return null
  return Math.round(samples.reduce((sum, n) => sum + n, 0) / samples.length)
}

const BLOCK_NAME = { maintenance: 'Maintenance', lockout: 'Locked out', internal: 'Blocked' }

/** The block that closes a machine now, or the next one today (FR-SW-UI-022). */
function blockLine(blocks, nowMs, timeZone) {
  const open = (blocks || [])
    .filter((block) => Date.parse(block.endTime) > nowMs)
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))[0]
  if (!open) return null
  const now = Date.parse(open.startTime) <= nowMs
  const name = BLOCK_NAME[open.type] || 'Blocked'
  const when = now ? `until ${formatVenueTime(open.endTime, timeZone)}` : `at ${formatVenueTime(open.startTime, timeZone)}`
  return { now, text: [`${name} ${when}`, open.reason].filter(Boolean).join(' · ') }
}

function sameGroup(item, groupId) {
  return String(item?.groupBookingId || '') === String(groupId) || String(item?.playGroupId || '') === String(groupId)
}

function groupPlayLine(groupId, reservations, playGroups, operatingIds, sessions, nowMs, preferredName = '') {
  if (!groupId) return ''
  const members = (reservations || []).filter((item) => (
    sameGroup(item, groupId)
    && item.status !== 'cancelled'
    && item.status !== 'no_show'
  ))
  if (!members.length) return ''
  const playing = members.filter((item) => {
    if (!operatingIds?.has(item.resourceId)) return false
    const start = Date.parse(item.startTime || '')
    if (!(start <= nowMs)) return false
    const end = Date.parse(item.endTime || '')
    if (end > nowMs) return true
    const superseded = (reservations || []).some((other) => (
      other !== item
      && other.resourceId === item.resourceId
      && other.status !== 'no_show'
      && other.status !== 'cancelled'
      && Date.parse(other.startTime) > start
      && Date.parse(other.startTime) <= nowMs
    ))
    return !superseded
  }).length
  const checked = members.filter((item) => (
    item.status === 'checked_in'
    || (sessions || []).some((session) => session.reservationId === item.slotId && session.status === 'active')
  )).length
  const name = preferredName || namedGroup(playGroups, groupId) || 'Group'
  const mediaIds = [...new Set(members.map((item) => item.mediaId).filter(Boolean))]
  const titleLocked = mediaIds.length === 1
  if (playing > 0) return `${name} · ${playing}/${members.length} Playing`
  return `${name} · ${checked}/${members.length} Checked In${titleLocked ? ' · Title Locked' : ''}`
}

/**
 * @param {{
 *   machines?: Array<Record<string, unknown>>,
 *   reservations?: Array<Record<string, unknown>>,
 *   sessions?: Array<Record<string, unknown>>,
 *   users?: Array<Record<string, unknown>>,
 *   incidents?: Array<unknown>,
 *   playGroups?: Array<Record<string, unknown>>,
 *   blocks?: Record<string, Array<Record<string, unknown>>>,
 *   now: Date,
 *   timeZone?: string,
 * }} input
 */
export function buildVenueBoard(input) {
  const nowMs = input.now.getTime()
  const timeZone = input.timeZone
  const users = input.users || []
  const reservations = input.reservations || []
  const sessions = input.sessions || []
  const cards = (input.machines || []).map((machine) => {
    const instanceId = String(machine.instanceId || '')
    const bookings = reservations
      .filter((item) => item.resourceId === instanceId && item.status !== 'cancelled')
      .slice()
      .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))
    const overlapping = bookings.find((item) => item.status !== 'no_show' && overlapsNow(item.startTime, item.endTime, nowMs))
    const openSession = sessions.find((item) => item.instanceId === instanceId && item.status === 'active')
    const session = openSession && !machineReportsIdle(machine, openSession, nowMs) ? openSession : undefined
    const linkOperating = machine.treadmillState === 'OPERATING'
      || machine.sessionActive === true
      || machine.playerSession?.active === true
      || Boolean(session)
    const started = bookings.filter((item) => item.status !== 'no_show' && Date.parse(item.startTime) <= nowMs)
    const upcoming = bookings.filter((item) => item.status !== 'no_show' && Date.parse(item.startTime) > nowMs)
    const targetSecEarly = turnoverTarget(input.turnoverTargetSeconds)
    const soon = upcoming.find((item) => Date.parse(item.startTime) - nowMs <= targetSecEarly * 1000)
    const bySession = session?.reservationId
      ? bookings.find((item) => item.slotId === session.reservationId)
      : null
    // A Player who is checked in early can start on the free machine, so they are who it is for now.
    const waitingHere = !linkOperating && upcoming[0]?.status === 'checked_in'
      && Date.parse(upcoming[0].startTime) - nowMs <= EARLY_START_MS ? upcoming[0] : null
    const current = overlapping || bySession || (linkOperating ? (started[started.length - 1] || soon || null) : null) || waitingHere || null
    const sessionName = playerName(users, session?.userId)
    const bookingName = bookedName(users, current)
    const who = sessionName || bookingName || machine.playerName || ''
    const mediaId = current?.mediaId || session?.mediaId || null
    const groupLabel = current?.groupName || session?.groupName || namedGroup(
      input.playGroups,
      session?.playGroupId,
      session?.groupBookingId,
      current?.playGroupId,
      current?.groupBookingId,
    )
    let activity = 'open'
    if (session) activity = 'playing'
    else if (current?.status === 'checked_in') activity = 'checked-in'
    else if (current) activity = 'booked'
    else if (upcoming.length) activity = 'upcoming'
    const healthState = String(machine.healthState || 'unknown')
    const next = upcoming.find((item) => item !== current) || null
    const nextName = bookedName(users, next)
    const previous = bookings.filter((item) => item.status !== 'no_show' && Date.parse(item.endTime) <= nowMs).at(-1) || null
    const flaggedBooking = bookings.some((item) => item.staffFlag)
      || Boolean(current?.staffFlag)
      || Boolean(machine.staffFlag)
    const liveHint = {
      linkUp: machine.linkUp,
      treadmillState: machine.treadmillState || null,
      safetyLatched: machine.safetyLatched === true,
      sessionActive: machine.playerSession
        ? machine.playerSession.active === true
        : (machine.sessionActive === true || Boolean(session)),
      playerSession: machine.playerSession || null,
      paused: machine.paused === true,
      lastSeen: machine.lastSeen,
      playerName: who || null,
      groupSessionId: session?.groupSessionId || current?.groupBookingId || null,
      staffFlag: flaggedBooking ? (current?.staffFlag || machine.staffFlag || 'flagged') : null,
      safetyReason: machine.safetyReason || null,
    }
    const liveStatus = machineLiveStatus(
      { ...machine, timezone: timeZone, groupBookingId: current?.groupBookingId || machine.groupBookingId },
      liveHint,
      input.now,
    )
    const targetSec = turnoverTarget(input.turnoverTargetSeconds)
    const operatingNow = liveStatus.key === 'operating' || activity === 'playing'
    let turnover = null
    if (!operatingNow && liveStatus.key === 'standby') {
      const unloadAt = Date.parse(machine.unloadStartedAt || '')
      const incoming = current?.status === 'checked_in' ? current : (next?.status === 'checked_in' ? next : null)
      if (Number.isFinite(unloadAt) && nowMs >= unloadAt && nowMs - unloadAt <= targetSec * 3 * 1000) {
        turnover = { phase: 'unloading', startedAt: new Date(unloadAt).toISOString(), targetSec }
      } else if (previous) {
        const elapsedMs = nowMs - Date.parse(previous.endTime)
        if (elapsedMs >= 0 && elapsedMs <= targetSec * 1000) {
          turnover = { phase: 'unloading', startedAt: previous.endTime, targetSec }
        }
      }
      if (!turnover && incoming) {
        const start = Date.parse(incoming.startTime)
        const windowStart = start - targetSec * 1000
        if (nowMs >= windowStart && nowMs < Date.parse(incoming.endTime)) {
          turnover = {
            phase: 'loading',
            startedAt: new Date(windowStart).toISOString(),
            targetSec,
            incomingName: bookedName(users, incoming),
          }
        }
      }
    }
    const gate = gateStatus(machine)
    const holdMs = (Number(input.holdMinutes) > 0 ? Number(input.holdMinutes) : 10) * 60 * 1000
    const noshowSoon = bookings.some((item) => {
      const start = Date.parse(item.startTime)
      return item.status === 'booked' && nowMs >= start && nowMs <= start + holdMs
    })
    const ineligible = [current, next].some((item) => item && !arrivalEligibility(item, users.find((user) => user.userId === item.userId)).ok)
    const alertKeys = [
      liveStatus.key === 'safety_stop' ? 'safety_stop' : '',
      liveStatus.key === 'link_down' ? 'link_down' : '',
      liveStatus.key === 'offline' ? 'offline' : '',
      gate.ok === false && liveStatus.key !== 'safety_stop' ? 'gate' : '',
      flaggedBooking ? 'flagged' : '',
      noshowSoon ? 'noshow' : '',
      ineligible ? 'ineligible' : '',
    ].filter(Boolean)
    const groupId = current?.groupBookingId || current?.playGroupId
      || session?.groupBookingId || session?.playGroupId
      || next?.groupBookingId || next?.playGroupId
      || ''
    return {
      instanceId,
      displayName: String(machine.displayName || instanceId),
      status: String(machine.status || ''),
      healthState,
      needsAttention: ATTENTION.has(healthState)
        || liveStatus.key === 'safety_stop'
        || liveStatus.key === 'offline'
        || liveStatus.key === 'link_down'
        || flaggedBooking,
      heardFrom: heardFromLabel(machine.lastSeen, input.now, timeZone),
      activity,
      headline: headlineFor(activity, sessionName, bookingName, current, next, nextName, timeZone),
      playerName: who,
      playerUserId: session?.userId || current?.userId || '',
      groupName: groupLabel,
      checkInStatus: current?.status || (session ? 'checked_in' : ''),
      checkInLabel: checkInLabel(current?.status || (session ? 'checked_in' : '')),
      mediaId,
      mediaName: mediaTitle(input.media, mediaId, current?.titleName || session?.titleName),
      reservationId: current?.slotId || session?.reservationId || '',
      reservationStart: current?.startTime || '',
      reservationEnd: current?.endTime || session?.endTime || '',
      inSession: liveStatus.key === 'operating' || activity === 'playing',
      until: current ? formatVenueTime(current.endTime, timeZone) : '',
      reservationTime: current
        ? `${formatVenueTime(current.startTime, timeZone)}–${formatVenueTime(current.endTime, timeZone)}`
        : '',
      productLabel: productShort(machine.productId),
      groupColor: groupColor(groupId),
      groupId,
      turnover,
      gate,
      block: blockLine(input.blocks?.[instanceId], nowMs, timeZone),
      alertKeys,
      nextBooking: next
        ? {
          time: formatVenueTime(next.startTime, timeZone),
          name: nextName || 'Player',
          startTime: next.startTime,
          ready: arrivalEligibility(next, users.find((person) => person.userId === next.userId)).ok,
          readiness: arrivalEligibility(next, users.find((person) => person.userId === next.userId)).label,
        }
        : null,
      liveStatus,
      flaggedBooking,
      groupBookingId: current?.groupBookingId || null,
      bookings: bookings
        .filter((item) => item.status !== 'no_show' && Date.parse(item.endTime) > nowMs)
        .slice(0, 4)
        .map((item) => ({
          slotId: item.slotId,
          time: formatVenueTime(item.startTime, timeZone),
          name: bookedName(users, item) || 'Player',
          status: item.status,
          staffFlag: item.staffFlag || null,
        })),
      noShowCount: bookings.filter((item) => item.status === 'no_show').length,
    }
  })
  cards.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { numeric: true, sensitivity: 'base' })
    || a.instanceId.localeCompare(b.instanceId))

  const activeBookings = reservations.filter((item) => item.status !== 'no_show' && item.status !== 'cancelled')
  const checkedIn = activeBookings.filter((item) => item.status === 'checked_in').length
  const completed = activeBookings.filter((item) => item.sessionStatus === 'completed').length
  const walkIns = waitingWalkIns(activeBookings, nowMs).length
  const openIncidents = (input.incidents || []).filter((item) => item.legalHold !== false).length
  const flaggedBookings = activeBookings.filter((item) => item.staffFlag).length
  const safetyStops = cards.filter((card) => card.liveStatus?.key === 'safety_stop').length
  const operating = cards.filter((card) => card.liveStatus?.key === 'operating').length
  const linkDown = cards.filter((card) => card.liveStatus?.key === 'link_down').length
  const online = cards.filter((card) => card.liveStatus?.key === 'operating' || card.liveStatus?.key === 'standby' || card.liveStatus?.key === 'safety_stop').length
  // A group is in progress when any of its machines is OPERATING, even if the
  // session list has not been joined onto the booking yet.
  const operatingIds = new Set(
    cards
      .filter((card) => {
        if (card.liveStatus?.key === 'offline' || card.liveStatus?.key === 'link_down') return false
        return card.liveStatus?.key === 'operating' || card.activity === 'playing'
      })
      .map((card) => card.instanceId),
  )
  const playingGroupIds = new Set(
    cards
      .filter((card) => operatingIds.has(card.instanceId) && card.groupId)
      .map((card) => String(card.groupId)),
  )
  const groupsInProgress = playingGroupIds.size
  const upcomingGroupBookings = activeBookings.filter((item) =>
    item.groupBookingId
    && item.status !== 'checked_in'
    && Date.parse(item.startTime || '') > nowMs)
  const confirmedGroupIds = new Set(upcomingGroupBookings.map((item) => String(item.groupBookingId)))
  const groupsConfirmed = confirmedGroupIds.size
  const nextGroupBooking = upcomingGroupBookings
    .slice()
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))[0]
  const nextGroupTime = nextGroupBooking ? formatVenueTime(nextGroupBooking.startTime, timeZone) : ''
  const offlineCount = cards.filter((card) => card.liveStatus?.key === 'offline').length
  const gateRefusals = cards.filter((card) => card.alertKeys?.includes('gate')).length
  const noshowSoon = cards.filter((card) => card.alertKeys?.includes('noshow')).length
  const ineligible = cards.filter((card) => card.alertKeys?.includes('ineligible')).length
  // A machine with two problems is one machine to go to.
  const actionNeeded = cards.filter((card) => card.alertKeys.length).length + openIncidents
  const targetSeconds = turnoverTarget(input.turnoverTargetSeconds)
  const arrivals = buildArrivals({
    reservations: activeBookings,
    users,
    machines: input.machines,
    now: input.now,
    timeZone,
    turnoverTargetSeconds: targetSeconds,
    holdMinutes: Number(input.holdMinutes) > 0 ? Number(input.holdMinutes) : 10,
    operatingInstanceIds: operatingIds,
  })
  const readinessGroupId = [...playingGroupIds][0]
    || nextGroupBooking?.groupBookingId
    || nextGroupBooking?.playGroupId
    || ''
  const alertItems = [
    safetyStops ? { key: 'safety_stop', label: `${safetyStops} SAFETY_STOP` } : null,
    linkDown ? { key: 'link_down', label: `${linkDown} Link down` } : null,
    offlineCount ? { key: 'offline', label: `${offlineCount} Offline` } : null,
    gateRefusals ? { key: 'gate', label: `${gateRefusals} gate refusal` } : null,
    ineligible ? { key: 'ineligible', label: `${ineligible} ineligible check-in` } : null,
    flaggedBookings ? { key: 'flagged', label: `${flaggedBookings} flagged booking${flaggedBookings === 1 ? '' : 's'}` } : null,
    noshowSoon ? { key: 'noshow', label: `${noshowSoon} approaching no-show` } : null,
  ].filter(Boolean)

  return {
    cards,
    arrivals,
    machineCount: cards.length,
    playing: cards.filter((card) => card.activity === 'playing').length,
    onTheBook: activeBookings.length,
    attention: cards.filter((card) => card.needsAttention).length,
    openIncidents,
    summary: {
      fleet: {
        online,
        operating,
        safetyStops,
        linkDown,
      },
      bookings: {
        total: activeBookings.length,
        checkedIn,
        completed,
        walkIns,
      },
      groups: {
        inProgress: groupsInProgress,
        confirmed: groupsConfirmed,
        nextTime: nextGroupTime,
        readiness: groupPlayLine(
          readinessGroupId,
          activeBookings,
          input.playGroups,
          operatingIds,
          sessions,
          nowMs,
          cards.find((card) => String(card.groupId) === String(readinessGroupId))?.groupName || '',
        ),
      },
      turnover: {
        averageSeconds: averageTurnoverSeconds(input.machines),
        targetSeconds,
      },
      alerts: {
        actionNeeded,
        safetyStops,
        flaggedBookings,
        items: alertItems,
      },
      sessions: {
        inSession: cards.filter((card) => card.inSession).length,
      },
    },
  }
}

export function buildArrivals({
  reservations = [],
  users = [],
  machines = [],
  now,
  timeZone,
  turnoverTargetSeconds = 300,
  holdMinutes = 10,
  operatingInstanceIds = null,
} = {}) {
  const nowMs = now.getTime()
  const windowMs = 30 * 60 * 1000
  const holdMs = holdMinutes * 60 * 1000
  const targetMs = Math.max(0, Number(turnoverTargetSeconds) || 0) * 1000
  const operating = operatingInstanceIds || new Set()
  return reservations
    .filter((item) => item.status === 'booked' || item.status === 'checked_in')
    .filter((item) => !['active', 'completed'].includes(item.sessionStatus))
    .map((item) => ({ item, start: Date.parse(item.startTime) }))
    .filter((row) => {
      if (!Number.isFinite(row.start) || Math.abs(row.start - nowMs) > windowMs) return false
      const end = Date.parse(row.item.endTime || '')
      if (Number.isFinite(end) && end <= nowMs) return false
      const bayOpen = operating.has(row.item.resourceId)
      const inWindow = row.start <= nowMs && end > nowMs
      const loadingIn = bayOpen && row.item.status === 'checked_in' && nowMs >= row.start - targetMs && end > nowMs
      if (bayOpen && (inWindow || loadingIn)) return false
      return true
    })
    .sort((a, b) => a.start - b.start)
    .map(({ item, start }) => {
      const user = users.find((row) => row.userId === item.userId)
      const eligible = arrivalEligibility(item, user)
      const machine = machines.find((row) => row.instanceId === item.resourceId)
      const loadStart = new Date(start - targetMs).toISOString()
      return {
        slotId: item.slotId,
        instanceId: item.resourceId,
        name: bookedName(users, item) || 'Player',
        machineName: machine?.displayName || item.resourceId || '',
        time: `${formatVenueTime(item.startTime, timeZone)}–${formatVenueTime(item.endTime, timeZone)}`,
        loadWindow: `${formatVenueTime(loadStart, timeZone)}–${formatVenueTime(item.startTime, timeZone)}`,
        eligible: eligible.ok,
        eligibilityLabel: eligible.label,
        canCheckIn: item.status === 'booked' && nowMs >= start - holdMs && nowMs <= Date.parse(item.endTime),
        status: item.status,
      }
    })
}

function headlineFor(activity, sessionName, bookingName, current, next, nextName, timeZone) {
  if (activity === 'playing') {
    const who = sessionName || bookingName || 'A player'
    const until = current ? formatVenueTime(current.endTime, timeZone) : ''
    return until ? `${who} is playing until ${until}` : `${who} is playing`
  }
  if (activity === 'checked-in') {
    return `${bookingName || 'A player'} is checked in`
  }
  if (activity === 'booked') {
    const until = current ? formatVenueTime(current.endTime, timeZone) : ''
    return until
      ? `${bookingName || 'A player'} is booked until ${until}`
      : `${bookingName || 'A player'} is booked now`
  }
  if (activity === 'upcoming' && next) {
    const when = formatVenueTime(next.startTime, timeZone)
    return nextName ? `${nextName} is next at ${when}` : `Next booking at ${when}`
  }
  return 'Nothing booked right now'
}
