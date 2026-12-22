/**
 * G-157: the console's two ways for Bandit staff to work inside a customer's records.
 *
 * - Impersonation (FR-SW-SVC-016): a Cloud Administrator acts as a customer's administrator. The
 *   cloud issues a 15-minute token; every request to that customer carries it in
 *   `x-bandit-impersonation`, so the audit log records both the administrator and the customer.
 * - Support access (FR-SW-AUTH-017): a Support Agent reads one customer's records for an open
 *   ticket. Requests carry the grant in `x-bandit-support-access`; the cloud allows reads only.
 *
 * Only one is in use at a time. Both end by themselves when they expire.
 */

export const IMPERSONATION_HEADER = 'x-bandit-impersonation'
export const SUPPORT_ACCESS_HEADER = 'x-bandit-support-access'

let current = null
const listeners = new Set()

function publish() {
  for (const fn of listeners) fn(current)
}

function live(session, nowMs) {
  if (!session) return null
  const ends = Date.parse(session.expiresAt || '')
  return Number.isFinite(ends) && ends > nowMs ? session : null
}

/** The session in use, or null once it has ended or expired. */
export function getSupportSession(nowMs = Date.now()) {
  return live(current, nowMs)
}

/** Call `fn` with the session whenever it changes. Returns the unsubscribe function. */
export function subscribeSupportSession(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Act as a customer's administrator: `{ token, operatorId, customerName, expiresAt }`. */
export function startImpersonation({ token, operatorId, customerName = '', expiresAt, impersonationId = '' }) {
  if (!token || !operatorId || !expiresAt) return
  current = { kind: 'impersonation', token, operatorId, customerName, expiresAt, impersonationId }
  publish()
}

/** Read a customer's records under a support grant: the grant as the cloud returned it. */
export function startSupportAccess(grant) {
  if (!grant?.grantId || !grant?.tenantId || !grant?.expiresAt) return
  current = {
    kind: 'support', grantId: grant.grantId, operatorId: grant.tenantId, ticketId: grant.ticketId || '',
    expiresAt: grant.expiresAt,
  }
  publish()
}

export function endSupportSession() {
  if (!current) return
  current = null
  publish()
}

/**
 * The headers one request carries. Impersonation applies only to requests to that customer, so a
 * page still loading another customer is never recorded as the customer's administrator.
 */
export function supportHeadersFor(tenant, nowMs = Date.now()) {
  const session = live(current, nowMs)
  if (!session) return {}
  if (session.kind === 'support') return { [SUPPORT_ACCESS_HEADER]: session.grantId }
  if (session.kind === 'impersonation' && tenant && tenant === session.operatorId) {
    return { [IMPERSONATION_HEADER]: session.token }
  }
  return {}
}
