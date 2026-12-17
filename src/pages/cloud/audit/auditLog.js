/** Plain words for the audit log (FR-SW-SVC-019). Pure, so it can be unit tested. */

export const AREAS = [
  ['', 'Everything'],
  ['reservation', 'Bookings'],
  ['session', 'Sessions'],
  ['user', 'Players'],
  ['role_binding', 'Staff roles'],
  ['staff_invitation', 'Staff invitations'],
  ['venue', 'Venues'],
  ['device', 'Machines'],
  ['media', 'Media'],
  ['incident', 'Incidents'],
  ['retention', 'Retention'],
  ['feature_flag', 'Feature flags'],
  ['support_access', 'Support access'],
]

const EVENTS = {
  'audit.data_export': "Exported a Player's records",
  'audit.erasure': "Erased a Player's personal details",
  'audit.retention_upsert': 'Changed how long records are kept',
  'audit.consent_grant': 'Recorded a consent',
  'audit.consent_revoke': 'Withdrew a consent',
  'audit.ccpa_opt_out': 'Opted a Player out of data sale',
  'admin.flag_override': 'Turned a feature on or off',
  'admin.impersonate': 'Opened a customer as their administrator',
  'role_binding.grant': 'Gave a staff role',
  'role_binding.revoke': 'Removed a staff role',
  'support_access.start': 'Bandit support access started',
  'support_access.end': 'Bandit support access ended',
  'access.denied': 'Refused a request',
  'venue.patch': 'Changed venue settings',
}

/** "staff_invitation.create" → "Staff invitation create" when there is no sentence for it. */
export function eventLabel(action) {
  const key = String(action || '')
  if (EVENTS[key]) return EVENTS[key]
  const words = key.replace(/[._-]+/g, ' ').trim()
  return words ? words[0].toUpperCase() + words.slice(1) : 'Unknown event'
}

export function actorLabel(actor = {}) {
  const who = actor?.username || actor?.sub || ''
  if (actor?.type === 'device') return who ? `Machine ${who}` : 'A machine'
  if (actor?.type === 'integration') return `Integration ${actor.integrationClientId || who}`.trim()
  if (!who) return 'System'
  return actor.supportAccess ? `${who} (Bandit support, ticket ${actor.supportAccess.ticketId})` : who
}

/** The details a reader can use, one "name: value" each. Nested values stay as JSON. */
export function detailLines(details) {
  return Object.entries(details || {})
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => {
      const name = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase()
      return `${name}: ${typeof value === 'object' ? JSON.stringify(value) : value}`
    })
}

/** Local calendar days to the instants the API compares. The end day is included. */
export function dayRange(fromDay, toDay) {
  const out = {}
  if (fromDay) out.from = new Date(`${fromDay}T00:00:00`).toISOString()
  if (toDay) out.to = new Date(`${toDay}T23:59:59.999`).toISOString()
  return out
}

/** Add an older page under the rows already shown, without repeating the boundary row. */
export function mergeOlder(rows, older) {
  const seen = new Set(rows.map((row) => row.auditId))
  return [...rows, ...older.filter((row) => !seen.has(row.auditId))]
}

/** "1095 days" → "3 years"; whole years and months only, otherwise days. */
export function keepFor(days) {
  const n = Number(days)
  if (n >= 365 && n % 365 === 0) return `${n / 365} ${n === 365 ? 'year' : 'years'}`
  return `${n} days`
}

export function grantState(grant, now = Date.now()) {
  if (grant?.status !== 'active') return 'Ended'
  return Date.parse(grant.expiresAt) > now ? 'Active' : 'Expired'
}
