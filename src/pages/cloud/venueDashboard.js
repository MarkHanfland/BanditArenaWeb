/**
 * Venue home (FR-SW-UI-018): every machine at the venue, who is on it, and what is booked today.
 * Plain functions so the board can be tested without the page.
 */

const ATTENTION = new Set(['stale', 'degraded', 'unhealthy', 'identity_mismatch', 'revoked'])

const ACTIVITY_ORDER = { playing: 0, 'checked-in': 1, booked: 2, upcoming: 3, open: 4 }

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

function playerName(users, userId) {
  if (!userId) return ''
  return users.find((user) => user.userId === userId)?.name || ''
}

/**
 * @param {{
 *   machines?: Array<Record<string, unknown>>,
 *   reservations?: Array<Record<string, unknown>>,
 *   sessions?: Array<Record<string, unknown>>,
 *   users?: Array<Record<string, unknown>>,
 *   incidents?: Array<unknown>,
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
    const current = bookings.find((item) => item.status !== 'no_show' && overlapsNow(item.startTime, item.endTime, nowMs))
    const upcoming = bookings.filter((item) => item.status !== 'no_show' && Date.parse(item.startTime) > nowMs)
    const session = sessions.find((item) => item.instanceId === instanceId && item.status === 'active')
    const sessionName = playerName(users, session?.userId)
    const bookingName = playerName(users, current?.userId)
    let activity = 'open'
    if (session) activity = 'playing'
    else if (current?.status === 'checked_in') activity = 'checked-in'
    else if (current) activity = 'booked'
    else if (upcoming.length) activity = 'upcoming'
    const healthState = String(machine.healthState || 'unknown')
    const next = upcoming[0] || null
    const nextName = playerName(users, next?.userId)
    return {
      instanceId,
      displayName: String(machine.displayName || instanceId),
      localApiUrl: String(machine.localApiUrl || ''),
      status: String(machine.status || ''),
      healthState,
      needsAttention: ATTENTION.has(healthState),
      heardFrom: heardFromLabel(machine.lastSeen, input.now, timeZone),
      activity,
      headline: headlineFor(activity, sessionName, bookingName, current, next, nextName, timeZone),
      until: current ? formatVenueTime(current.endTime, timeZone) : '',
      bookings: bookings
        .filter((item) => item.status !== 'no_show' && Date.parse(item.endTime) > nowMs)
        .slice(0, 4)
        .map((item) => ({
          slotId: item.slotId,
          time: formatVenueTime(item.startTime, timeZone),
          name: playerName(users, item.userId) || 'Player',
          status: item.status,
        })),
      noShowCount: bookings.filter((item) => item.status === 'no_show').length,
    }
  })
  cards.sort((a, b) => (ACTIVITY_ORDER[a.activity] - ACTIVITY_ORDER[b.activity]) || a.displayName.localeCompare(b.displayName))
  return {
    cards,
    machineCount: cards.length,
    playing: cards.filter((card) => card.activity === 'playing').length,
    onTheBook: reservations.filter((item) => item.status !== 'no_show' && item.status !== 'cancelled').length,
    attention: cards.filter((card) => card.needsAttention).length,
    openIncidents: (input.incidents || []).length,
  }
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
