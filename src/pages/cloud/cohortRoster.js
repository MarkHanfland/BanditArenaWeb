/** Pure helpers for the Training Dashboard (training) console screen. */

/** Figures for the trainees on screen. An empty list is 0, never the whole venue's count. */
export function statsOf(trainees = []) {
  const count = (test) => trainees.filter(test).length
  return {
    totalTrainees: trainees.length,
    checkedIn: count((t) => t.checkedIn),
    readyToStart: count((t) => t.sessionStatus === 'ready'),
    actionNeeded: count((t) => ['stopped', 'link_down', 'blocked'].includes(t.sessionStatus)),
  }
}

const pill = (bgcolor, color, border) => ({ bgcolor, color, border: `1px solid ${border}` })
const PILL = {
  good: pill('rgba(76, 175, 80, 0.18)', '#c8e6c9', '#4caf50'),
  ready: pill('rgba(77, 182, 196, 0.16)', '#b2ebf2', '#4db6c4'),
  warn: pill('rgba(240, 162, 2, 0.16)', '#ffe0a3', '#f0a202'),
  bad: pill('rgba(183, 28, 28, 0.28)', '#ffcdd2', '#e57373'),
  quiet: pill('rgba(255,255,255,0.06)', '#b0bec5', 'rgba(255,255,255,0.18)'),
}

export function eligibilityChip(trainee) {
  if (trainee?.eligibility === 'action_needed' || trainee?.eligibility === 'missing') {
    const reason = trainee.eligibilityReason || 'Action Needed'
    return {
      label: `Action Needed • ${reason}`,
      color: 'error',
      sx: { bgcolor: 'rgba(229, 115, 115, 0.2)', color: '#ffcdd2', border: '1px solid #e57373' },
    }
  }
  if (trainee?.sessionStatus === 'finished' || trainee?.sessionStatus === 'no_show') {
    return {
      label: trainee.sessionStatus === 'finished' ? 'Checked In' : 'Not Checked In',
      color: 'default',
      sx: PILL.quiet,
    }
  }
  if (trainee?.checkedIn || trainee?.runActive || trainee?.paused) {
    return {
      label: 'Checked In • Eligible',
      color: 'success',
      sx: { bgcolor: 'rgba(76, 175, 80, 0.18)', color: '#c8e6c9', border: '1px solid #4caf50' },
    }
  }
  if (trainee?.eligibility === 'eligible') {
    return {
      label: 'Not Checked In • Eligible',
      color: 'info',
      sx: { bgcolor: 'rgba(77, 182, 196, 0.16)', color: '#b2ebf2', border: '1px solid #4db6c4' },
    }
  }
  return {
    label: 'Missing',
    color: 'default',
    sx: { bgcolor: 'rgba(255,255,255,0.06)', color: '#cfd8dc', border: '1px solid rgba(255,255,255,0.2)' },
  }
}

export function formatRunElapsed(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds))) return null
  const s = Math.max(0, Math.round(Number(seconds)))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}m ${String(r).padStart(2, '0')}s`
}

const SESSION_STATUS = {
  in_run: ['In Run', 'good'],
  paused: ['Paused', 'warn'],
  stopped: ['Safety Stop', 'bad'],
  link_down: ['Machine not connected', 'warn'],
  machine_busy: ['Machine in use', 'warn'],
  ready: ['Ready to Start', 'ready'],
  blocked: ['Blocked', 'bad'],
  finished: ['Finished', 'quiet'],
  no_show: ['No-Show', 'quiet'],
  scheduled: ['Scheduled', 'quiet'],
}

/** The state the cloud read from the machine, so a stop or a lost link is never shown as In Run. */
export function sessionStatusChip(trainee) {
  const status = SESSION_STATUS[trainee?.sessionStatus] ? trainee.sessionStatus : 'scheduled'
  const [name, tone] = SESSION_STATUS[status]
  const elapsed = status === 'in_run' || status === 'paused' ? formatRunElapsed(trainee.runElapsedSeconds) : null
  return { status, label: elapsed ? `${name} • ${elapsed}` : name, sx: PILL[tone] }
}

export function traineeSubtitle(trainee) {
  return [trainee?.timeLabel, trainee?.rank, trainee?.scenario].filter(Boolean).join(' • ')
}

const ACTIONS = {
  safety_stop: { label: 'Safety Stop', kind: 'safety_stop', color: 'error', variant: 'contained' },
  safety_start: { label: 'Safety Start', kind: 'safety_start', color: 'success', variant: 'contained' },
  resume_run: { label: 'Resume Run', kind: 'resume', color: 'primary', variant: 'contained' },
  check_in: { label: 'Check In', kind: 'check_in', color: 'primary', variant: 'contained' },
  start_run: { label: 'Start Run', kind: 'start', color: 'primary', variant: 'contained' },
  resolve: { label: 'Resolve', kind: 'resolve', color: 'primary', variant: 'contained' },
}

/** The one action the cloud offers for this trainee, or null when there is nothing to do. */
export const traineeAction = (trainee) => ACTIONS[trainee?.action] || null

/** "Cargo Run (ready on 3 of 4 machines)". */
export function mediaLabel(item) {
  const title = item.title || item.mediaId
  if (!item.classMachines) return title
  return item.stagedAcrossFleet
    ? `${title} (ready on every class machine)`
    : `${title} (ready on ${item.stagedMachines} of ${item.classMachines} machines)`
}

export function machineLabel(trainee) {
  return trainee?.machineName || trainee?.resourceId || 'Unassigned'
}

export function cohortOptions(board) {
  if (Array.isArray(board?.cohorts) && board.cohorts.length) return board.cohorts
  const map = new Map()
  for (const t of board?.trainees || []) {
    const id = t.optionId || `${t.cohortId}:${t.blockId}`
    if (!map.has(id)) {
      map.set(id, {
        id,
        cohortId: t.cohortId,
        blockId: t.blockId,
        name: t.cohortName || 'Cohort',
        label: t.cohortName || 'Cohort',
      })
    }
  }
  return [...map.values()]
}

export function mediaOptions(board) {
  if (Array.isArray(board?.media) && board.media.length) return board.media
  const map = new Map()
  for (const t of board?.trainees || []) {
    if (!t.mediaId) continue
    if (!map.has(t.mediaId)) {
      map.set(t.mediaId, {
        mediaId: t.mediaId,
        title: t.scenario || t.mediaId,
      })
    }
  }
  return [...map.values()]
}

export function filterTrainees(trainees = [], { cohortOptionId, mediaId } = {}) {
  return trainees.filter((t) => {
    if (cohortOptionId) {
      const id = t.optionId || `${t.cohortId}:${t.blockId}`
      if (id !== cohortOptionId && t.cohortId !== cohortOptionId) return false
    }
    if (mediaId && t.mediaId && t.mediaId !== mediaId) return false
    return true
  })
}

/** One machine for each trainee, in order. A class that does not fit says so before it is booked. */
export function seatPlan(trainees = [], machines = [], { date = '', time = '', minutes = 0, weeks = 0, mediaId = '' } = {}) {
  const usable = machines.filter((machine) => machine.status !== 'decommissioned' && machine.status !== 'pending_registration')
  const fits = trainees.length <= usable.length
  const whole = (value, min, max) => Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max
  const seats = fits
    ? trainees.map((trainee, index) => ({ userId: trainee.userId, resourceId: usable[index].instanceId, ...(mediaId ? { mediaId } : {}) }))
    : []
  let note = `Each of the ${trainees.length} trainees gets a machine.`
  if (trainees.length === 1) note = 'The trainee gets one machine.'
  if (!fits) note = `This venue has ${usable.length} machines for ${trainees.length} trainees. Split the cohort to book a class.`
  else if (!whole(minutes, 5, 240)) note = 'Minutes are from 5 to 240.'
  else if (!whole(weeks, 1, 26)) note = 'Weeks are from 1 to 26.'
  return { seats, note, ready: Boolean(fits && seats.length && date && time) && whole(minutes, 5, 240) && whole(weeks, 1, 26) }
}

/** What a class booking did, in one message. Times that were not free are named. */
export function blockSummary(result, nameOf) {
  const booked = result.data?.booked || []
  const failed = result.data?.failed || result.details?.failed || []
  const reasons = failed.slice(0, 3)
    .map((seat) => `${nameOf(seat.userId)} on ${String(seat.startTime).slice(0, 10)}: ${seat.error}`).join(' ')
  const more = failed.length > 3 ? ` And ${failed.length - 3} more.` : ''
  if (result.error && !failed.length) return { severity: 'error', text: result.error }
  if (!booked.length) return { severity: 'error', text: `Nothing could be booked. ${reasons}${more}` }
  const done = `Booked ${booked.length} ${booked.length === 1 ? 'seat' : 'seats'}.`
  if (!failed.length) return { severity: 'success', text: done }
  return { severity: 'warning', text: `${done} ${failed.length} could not be booked. ${reasons}${more}` }
}
