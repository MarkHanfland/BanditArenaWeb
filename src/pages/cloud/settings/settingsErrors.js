/** The cloud's refusals in the words of Venue Settings. Anything else keeps the cloud's own message. */
const many = (count, one, more) => (count === 1 ? one : `${count} ${more}`)

const TEXT = {
  SCHEDULE_ORPHANS: ({ count = 0 }) => `${many(count, 'A booking is', 'bookings are')} in the way. The list above is up to date now.`,
  POLICY_PROFILE_SESSION_ACTIVE: () => 'A session is running. Wait for it to end, then try again.',
  BOOKINGS_NOT_CANCELLED: () => 'Not every booking could be cancelled, so nothing else was changed. Try again to finish.',
  POLICY_PROFILE_HOME_LOCKED: () => 'A home stays a home. Contact Bandit support to change it.',
  PARTY_SIZE_INVALID: ({ max }) => `The largest party can be from 1 to ${max}, the number of ride machines.`,
  MAX_PLAYER_SPEED_INVALID: ({ max }) => (max
    ? `The slowest machine here runs at ${max} m/s. Enter that or less.`
    : 'Enter a speed that every machine here can run.'),
  RIDE_NOT_AVAILABLE: () => 'That title cannot be the ride at this venue. Choose another one in Experience Library.',
  INTEGRATION_SITE_DENIED: () => 'That booking system is not connected to this venue.',
  SCHEDULE_PROFILE: () => 'A Theme Park venue runs a queue and has no schedule.',
  MACHINE_PROFILE_VENUE: () => 'Only a machine at a Booking or Training venue can run as a ride.',
}

export function refusalText(result) {
  const text = TEXT[result?.code]?.(result.details || {})
  if (!text) return result?.error || ''
  return result.correlationId ? `${text} Reference: ${result.correlationId}` : text
}
