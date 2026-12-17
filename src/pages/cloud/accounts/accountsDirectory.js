/**
 * FR-SW-SVC-003 / FR-SW-UI-022: customers with their venues, for the admin screen. A customer has one
 * operator account of its own, which holds its staff. A venue is usually in that account. When it is in the
 * account of another customer, that customer operates it, and the venue says so.
 */
import { UNASSIGNED, accountName, byName } from '../../../session/scopeAccess.js'

export { UNASSIGNED }

export const isOpen = (row) => row?.status !== 'deactivated'

export function buildDirectory({ operators = [], customers = [] } = {}) {
  const rows = new Map(customers.map((customer) => [customer.customerId, { ...customer, account: null, venues: [] }]))
  const rowFor = (customerId, name) => {
    // The customer list can fail while the venue list loads. The names still come with the venues.
    if (!rows.has(customerId)) rows.set(customerId, { customerId, name: name || customerId, unknown: customerId !== UNASSIGNED, account: null, venues: [] })
    return rows.get(customerId)
  }
  for (const operator of operators) {
    if (operator.customerId) rowFor(operator.customerId, operator.customerName).account = operator
    for (const venue of operator.venues || []) {
      const row = venue.ownerCustomerId ? rowFor(venue.ownerCustomerId, venue.ownerName) : rowFor(UNASSIGNED, 'No customer assigned')
      row.venues.push({
        ...venue,
        operatorId: operator.operatorId,
        accountOpen: isOpen(operator),
        operatedBy: venue.ownerCustomerId && operator.customerId === venue.ownerCustomerId ? '' : accountName(operator),
      })
    }
  }
  return [...rows.values()].map((row) => ({
    ...row,
    // A customer whose account was closed on its own has no access either, so it can be reactivated here.
    status: isOpen(row) && (!row.account || isOpen(row.account)) ? 'active' : 'deactivated',
    venuesUnavailable: Boolean(row.account?.venuesUnavailable),
    venues: row.venues.sort(byName),
    openVenues: row.venues.filter(isOpen).length,
  })).sort((a, b) => (a.customerId === UNASSIGNED) - (b.customerId === UNASSIGNED) || byName(a, b))
}

const contains = (needle, ...parts) => parts.filter(Boolean).join(' ').toLowerCase().includes(needle)

/**
 * Customers that match the search and status. `matchedVenues` names the venues that caused the match when
 * the customer itself did not.
 */
export function filterCustomers(customers, { query = '', status = 'active' } = {}) {
  const needle = query.trim().toLowerCase()
  return customers.flatMap((customer) => {
    if (status === 'active' && !isOpen(customer)) return []
    // A closed venue is found here too, under a customer that is still open.
    if (status === 'deactivated' && isOpen(customer) && customer.venues.every(isOpen)) return []
    if (!needle || contains(needle, customer.name, customer.customerId, customer.billingEmail)) return [customer]
    const matchedVenues = customer.venues.filter((venue) => contains(needle, venue.name, venue.venueId, venue.formattedAddress)).map((venue) => venue.name)
    return matchedVenues.length ? [{ ...customer, matchedVenues }] : []
  })
}

const count = (n, one, many = `${one}s`) => `${n || 0} ${n === 1 ? one : many}`

/** What the confirmation says. */
export function deactivationText(kind, name, impact = {}) {
  const note = impact.upcomingBookings
    ? 'The upcoming bookings are cancelled and refunded in full, and the players are told. Reactivating does not bring them back.'
    : ''
  const reached = [count(impact.machines, 'machine'), count(impact.upcomingBookings, 'upcoming booking')]
  if (kind === 'venues') {
    return {
      lead: `${name} leaves the venue list and stops taking bookings.`,
      facts: [...reached, `${count(impact.staff, 'staff member')} assigned to this venue`],
      note,
    }
  }
  const others = impact.staysOpenFor || []
  return {
    lead: others.length
      ? `${name} and its venues close. Its staff keep access to the venues it operates for other customers: ${others.map((venue) => venue.name).join(', ')}.`
      : `${name} and its venues close, and all of its staff lose access at once.`,
    facts: [count(impact.activeVenues, 'active venue'), ...reached, count(impact.staff, 'staff member')],
    note,
  }
}

/** Only the fields that changed, so saving a name never touches anything else. */
export function changedFields(before, after) {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => (before[key] ?? '') !== (value ?? '')))
}

export const looksLikeEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim())
