import { formatVenueTime } from '../venueDashboard.js'

const EXCLUDED = new Set(['SAFETY_STOP', 'PAUSE', 'PAUSED', 'SESSION_PAUSED'])

function asSeconds(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function mergeIntervals(intervals) {
  const sorted = intervals.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])
  const out = []
  for (const [a, b] of sorted) {
    const last = out[out.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

function titleIntervals(timeline, end) {
  const titleEvents = Array.isArray(timeline?.titleEvents) ? timeline.titleEvents : []
  if (titleEvents.length) {
    const intervals = []
    const open = new Map()
    for (const event of titleEvents) {
      const mediaId = event?.mediaId
      if (!mediaId) continue
      const type = String(event.type || event.event || '')
      const t = asSeconds(event.startTime ?? event.t ?? event.time) ?? 0
      if (type === 'title.started' || type === 'started') open.set(mediaId, t)
      else if (type === 'title.stopped' || type === 'stopped') {
        const start = open.has(mediaId) ? open.get(mediaId) : 0
        open.delete(mediaId)
        intervals.push({ mediaId, startTime: start, endTime: Math.min(t, end) })
      }
    }
    for (const [mediaId, start] of open.entries()) intervals.push({ mediaId, startTime: start, endTime: end })
    return intervals
  }
  return (timeline?.vrScenes || []).map((scene) => ({
    mediaId: scene?.mediaId,
    startTime: asSeconds(scene.startTime) ?? 0,
    endTime: asSeconds(scene.endTime) ?? end,
  }))
}

export function titleIntervalsForTimeline(timeline, end) {
  const resolvedEnd = Number.isFinite(Number(end)) ? Math.max(0, Number(end)) : 0
  return titleIntervals(timeline, resolvedEnd)
}

export function formatDurationWords(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(r).padStart(2, '0')}s`
  return `${m}m ${String(r).padStart(2, '0')}s`
}

export function sessionElapsedSec(deviceSession, cloudSession, nowMs) {
  const started = Number(deviceSession?.startedAt)
  if (deviceSession?.active !== false && Number.isFinite(started) && started > 1e11) {
    return Math.max(0, (nowMs - started) / 1000)
  }
  const iso = Date.parse(cloudSession?.startTime || '')
  if ((cloudSession?.status === 'active' || deviceSession?.active === true) && Number.isFinite(iso)) {
    return Math.max(0, (nowMs - iso) / 1000)
  }
  const reported = Number(deviceSession?.durationSec)
  if (Number.isFinite(reported) && reported >= 0 && (deviceSession?.active === true || cloudSession?.status === 'active')) {
    return reported
  }
  return null
}

export function playIsHeld({ treadmillState, machineState, safetyLatched, session }) {
  const state = String(treadmillState ?? machineState ?? '')
  if (safetyLatched === true || state === '3' || state === 'SAFETY_STOP') return true
  if (session?.paused === true || session?.status === 'paused') return true
  return false
}

/** Active seconds of the current title. Pauses and safety stops are left out. */
export function activePlaySeconds({ timeline, mediaId, elapsedSec, heldFromSec }) {
  if (!mediaId) return null
  const end = Number.isFinite(Number(elapsedSec)) ? Math.max(0, Number(elapsedSec)) : null
  if (end == null) return null
  const scenes = titleIntervals(timeline, end).filter((scene) => scene?.mediaId)
  const excluded = mergeIntervals([
    ...(timeline?.safetyEvents || [])
      .filter((event) => EXCLUDED.has(String(event.type || event.event || '').toUpperCase()))
      .map((event) => {
        const start = asSeconds(event.startTime ?? event.t ?? event.time)
        const stop = asSeconds(event.endTime) ?? end
        return start == null ? null : [start, Math.min(stop, end)]
      })
      .filter(Boolean),
    ...(Number.isFinite(heldFromSec) ? [[Math.max(0, heldFromSec), end]] : []),
  ])
  const uncovered = () => {
    let seconds = end
    for (const [start, stop] of excluded) seconds -= Math.max(0, Math.min(end, stop) - Math.max(0, start))
    return Math.max(0, seconds)
  }
  if (!scenes.length) return uncovered()
  let total = 0
  let matched = false
  for (const scene of scenes) {
    if (scene.mediaId !== mediaId) continue
    matched = true
    const start = Math.max(0, asSeconds(scene.startTime) ?? 0)
    const stop = Math.min(asSeconds(scene.endTime) ?? end, end)
    if (!(stop > start)) continue
    let active = stop - start
    for (const [x, y] of excluded) active -= Math.max(0, Math.min(stop, y) - Math.max(start, x))
    total += Math.max(0, active)
  }
  return matched ? total : uncovered()
}

export function reservationWindowLabel(start, end, timeZone) {
  const open = formatVenueTime(start, timeZone)
  const close = formatVenueTime(end, timeZone)
  if (open && close) return `${open} – ${close}`
  return open || close || ''
}

export function groupTitleLocked(session) {
  if (!session || typeof session !== 'object') return false
  return Boolean(session.groupSessionId || session.groupBookingId || session.playGroupId || session.groupId)
}

function text(value) {
  const raw = value == null ? '' : String(value).trim()
  return raw
}

export function buildDashboardStatus({
  profile = 'booking',
  active = false,
  playerName = '',
  reservationStart = '',
  reservationEnd = '',
  timeZone = '',
  groupId = '',
  groupName = '',
  partyLabel = '',
  partyColor = '',
  venueTitle = '',
  venueImage = '',
  cohortName = '',
  mediaId = '',
  mediaName = '',
  mediaImage = '',
  playSeconds = null,
} = {}) {
  const name = text(playerName)
  const title = text(mediaName) || text(mediaId)
  let player
  if (profile === 'theme_park') {
    player = {
      primary: text(partyLabel) || 'None · Ready to Board',
      secondary: '',
      badge: '',
      partyColor: text(partyColor),
    }
  } else if (!active) {
    player = { primary: 'Not reported', secondary: '', badge: '' }
  } else if (profile === 'home') {
    player = { primary: name || 'Not reported', secondary: '', badge: '' }
  } else if (profile === 'training') {
    player = {
      primary: name || 'Not reported',
      secondary: text(cohortName) || 'Not reported',
      badge: '',
    }
  } else {
    const windowLabel = reservationWindowLabel(reservationStart, reservationEnd, timeZone)
    player = {
      primary: name || 'Not reported',
      secondary: windowLabel || 'Not reported',
      badge: groupId ? (text(groupName) || 'Group') : '',
    }
  }
  const locked = active && groupTitleLocked({ groupId, groupSessionId: groupId })
  if (profile === 'theme_park') {
    const fixed = text(venueTitle) || title
    return {
      player,
      media: {
        title: fixed ? `${fixed} (Venue Fixed)` : 'Not reported',
        image: text(venueImage) || text(mediaImage),
        playLabel: active && playSeconds != null ? formatDurationWords(playSeconds) : '',
        groupLocked: false,
      },
    }
  }
  return {
    player,
    media: {
      title: active && title ? title : 'Not reported',
      image: active ? text(mediaImage) : '',
      playLabel: active && playSeconds != null ? formatDurationWords(playSeconds) : 'Not reported',
      groupLocked: Boolean(locked && groupId),
    },
  }
}
