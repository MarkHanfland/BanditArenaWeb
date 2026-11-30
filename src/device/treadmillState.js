export const TREADMILL_STATE_MAP = {
  0: { label: 'Startup', color: 'warning' },
  1: { label: 'Failure', color: 'error' },
  2: { label: 'Operating', color: 'success' },
  3: { label: 'Safety Stop', color: 'error' },
  4: { label: 'Calibration', color: 'info' },
  5: { label: 'Standby', color: 'warning' },
}

/** The cloud device link reports the state by its IDL enumerator name. */
const TREADMILL_STATE_NAMES = {
  STARTUP: 0,
  FAILURE: 1,
  OPERATING: 2,
  SAFETY_STOP: 3,
  SYSTEM_CALIBRATION: 4,
  USER_STANDBY: 5,
}

function stateInfo(state) {
  const code = typeof state === 'string' && state in TREADMILL_STATE_NAMES
    ? TREADMILL_STATE_NAMES[state]
    : state
  return code == null ? null : TREADMILL_STATE_MAP[code] || null
}

export function treadmillStateInfo(state) {
  return stateInfo(state) || { label: 'Unknown', color: 'default' }
}

/**
 * Status-bar treadmill label.
 * With no Player session, never show Unknown: show Offline when the state is not known.
 * Standby is a real state (the machine is ready), so it is never shown as Offline.
 */
export function treadmillStatusForSession(state, { sessionActive = false } = {}) {
  if (!sessionActive && !stateInfo(state)) {
    return { label: 'Offline', color: 'default' }
  }
  return treadmillStateInfo(state)
}
