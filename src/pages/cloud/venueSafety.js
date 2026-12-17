/** Venue Settings safety fields (FR-SW-SAFE-015, FR-SW-CFG-012). */

export const SAFETY_STOP_RESET_RULES = [
  {
    value: 'operator',
    label: 'Staff only',
    description: 'An Operator, an Administrator or the Front Desk resets every safety stop.',
  },
  {
    value: 'player_or_operator',
    label: 'Player or staff, after a fall',
    description: 'After a fall, the Player can also reset the stop by standing still in the center of the tread. Staff reset every other stop. A machine with a drop deck still needs staff.',
  },
]

export const HOLD_SECONDS = [3, 4, 5, 6, 7, 8, 9, 10]
const MIN_SPEED_MPS = 0.5
const MPH_PER_MPS = 2.23694

export function safetyFormFromVenue(venue) {
  return {
    safetyStopReset: venue?.safetyStopReset === 'player_or_operator' ? 'player_or_operator' : 'operator',
    safetyStopResetHoldSeconds: HOLD_SECONDS.includes(venue?.safetyStopResetHoldSeconds) ? venue.safetyStopResetHoldSeconds : 3,
    maxPlayerSpeedMps: venue?.maxPlayerSpeedMps != null ? String(venue.maxPlayerSpeedMps) : '',
  }
}

/** What is wrong with a typed speed, or ''. The cloud checks the upper limit, which depends on the machines. */
export function speedProblem(text) {
  const value = String(text ?? '').trim()
  if (value === '') return ''
  const speed = Number(value)
  return Number.isFinite(speed) && speed >= MIN_SPEED_MPS ? '' : `Enter ${MIN_SPEED_MPS} m/s or more, or leave it blank for no venue limit.`
}

export function speedInMph(text) {
  const value = String(text ?? '').trim()
  return value === '' || speedProblem(value) ? '' : `${(Number(value) * MPH_PER_MPS).toFixed(1)} mph`
}

/**
 * Only the safety values that changed. An unrelated save must not be refused because a slower
 * machine arrived after the speed limit was set.
 */
export function safetyPatch(form, venue) {
  const before = safetyFormFromVenue(venue)
  const patch = {}
  if (form.safetyStopReset !== before.safetyStopReset) patch.safetyStopReset = form.safetyStopReset
  if (form.safetyStopResetHoldSeconds !== before.safetyStopResetHoldSeconds) {
    patch.safetyStopResetHoldSeconds = form.safetyStopResetHoldSeconds
  }
  const speed = String(form.maxPlayerSpeedMps ?? '').trim()
  if (speed !== before.maxPlayerSpeedMps) patch.maxPlayerSpeedMps = speed === '' ? null : Number(speed)
  return patch
}
