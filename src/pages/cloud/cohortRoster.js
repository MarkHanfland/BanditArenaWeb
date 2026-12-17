/** Pure helpers for the Training Dashboard (training) console screen. */

export function rosterStats(board) {
  const stats = board?.stats || {}
  const total = stats.totalTrainees ?? 0
  const checkedIn = stats.checkedIn ?? 0
  return {
    totalTrainees: total,
    checkedIn,
    checkedInLabel: `${checkedIn} / ${total}`,
    readyToStart: stats.readyToStart ?? stats.eligibleReady ?? 0,
    eligibleReady: stats.eligibleReady ?? 0,
    actionNeeded: stats.actionNeeded ?? 0,
  }
}

export function eligibilityChip(trainee) {
  if (trainee?.eligibility === 'action_needed' || trainee?.eligibility === 'missing') {
    const reason = trainee.eligibilityReason || 'Action Needed'
    return {
      label: reason.toLowerCase().includes('waiver') ? `Action Needed • ${reason}` : `Action Needed • ${reason}`,
      color: 'error',
      sx: { bgcolor: 'rgba(229, 115, 115, 0.2)', color: '#ffcdd2', border: '1px solid #e57373' },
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

export function sessionStatusChip(trainee) {
  const status = trainee?.sessionStatus
    || (trainee?.runActive ? 'in_run' : null)
    || (trainee?.paused ? 'pending_restart' : null)
    || (trainee?.eligibility === 'action_needed' || trainee?.eligibility === 'missing' ? 'blocked' : null)
    || ((trainee?.checkedIn && trainee?.eligibility === 'eligible') ? 'ready' : 'scheduled')

  if (status === 'in_run') {
    const elapsed = formatRunElapsed(trainee.runElapsedSeconds)
    return {
      status,
      label: elapsed ? `In Run • ${elapsed}` : 'In Run',
      sx: { bgcolor: 'rgba(76, 175, 80, 0.18)', color: '#c8e6c9', border: '1px solid #4caf50' },
    }
  }
  if (status === 'ready') {
    return {
      status,
      label: trainee?.gateOk === false ? 'Ready • Gate Check' : 'Ready • Gate OK',
      sx: { bgcolor: 'rgba(77, 182, 196, 0.16)', color: '#b2ebf2', border: '1px solid #4db6c4' },
    }
  }
  if (status === 'pending_restart') {
    return {
      status,
      label: 'Pending Restart • Paused',
      sx: { bgcolor: 'rgba(240, 162, 2, 0.16)', color: '#ffe0a3', border: '1px solid #f0a202' },
    }
  }
  if (status === 'blocked') {
    return {
      status,
      label: 'Blocked',
      sx: { bgcolor: 'rgba(183, 28, 28, 0.28)', color: '#ffcdd2', border: '1px solid #e57373' },
    }
  }
  return {
    status: 'scheduled',
    label: 'Scheduled',
    sx: { bgcolor: 'rgba(255,255,255,0.06)', color: '#b0bec5', border: '1px solid rgba(255,255,255,0.18)' },
  }
}

export function traineeSubtitle(trainee) {
  const bits = ['Details']
  if (trainee?.rank) bits.push(trainee.rank)
  bits.push('Details')
  return bits.join(' • ')
}

export function traineeAction(trainee) {
  const status = sessionStatusChip(trainee).status
  if (status === 'in_run' || trainee?.action === 'safety_stop' || trainee?.action === 'inspect_stop') {
    return { label: 'Safety Stop', kind: 'safety_stop', color: 'error', variant: 'contained' }
  }
  if (status === 'pending_restart' || trainee?.action === 'resume_run') {
    return { label: 'Resume Run', kind: 'resume', color: 'primary', variant: 'contained' }
  }
  if (trainee?.action === 'check_in' || (trainee?.eligibility === 'eligible' && !trainee?.checkedIn)) {
    return { label: 'Check In', kind: 'check_in', color: 'primary', variant: 'contained' }
  }
  if (trainee?.action === 'start_run' || (trainee?.eligibility === 'eligible' && trainee?.checkedIn)) {
    return { label: 'Start Run', kind: 'start', color: 'primary', variant: 'contained' }
  }
  return { label: 'Resolve', kind: 'resolve', color: 'primary', variant: 'contained' }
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
        stagedAcrossFleet: true,
        label: `${t.scenario || t.mediaId} (Staged across fleet)`,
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
