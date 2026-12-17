/**
 * FR-SW-UI-014: what the header lets a person choose: a customer, then one of its venues. Everything here
 * follows from what the cloud says the caller can open, not from the name of their role. The cloud checks
 * every request again, so nothing here widens access.
 *
 * Each venue sits in an operator account (`operatorId`), which the cloud uses to keep data apart. Nobody
 * chooses it: it follows from the venue.
 */

const open = (item) => Boolean(item) && item.status !== 'deactivated'
const text = (...parts) => parts.filter(Boolean).join(' ').toLowerCase()

/** Venues that no customer owns yet. Only a Cloud Administrator sees them under this name. */
export const UNASSIGNED = 'unassigned'

export const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base', numeric: true })

export function openVenues(venues) {
  return (venues || []).filter((venue) => venue?.venueId && open(venue))
}

/** The customer an operator account belongs to, by name. An account without one shows its own name. */
export function accountName(account) {
  return account?.customerName || account?.name || account?.operatorId || ''
}

/**
 * The customers a person can open, each with its open venues. `operators` are the accounts the cloud
 * returned. `operatorId` on a customer is the account to use when no venue is open.
 */
export function customersFrom(operators, { admin = false } = {}) {
  const found = new Map()
  const entry = (customerId, name, operatorId) => {
    if (!found.has(customerId)) found.set(customerId, { customerId, name, operatorId, venues: [] })
    return found.get(customerId)
  }
  for (const account of (operators || []).filter((row) => row?.operatorId && open(row))) {
    const { operatorId } = account
    const venues = openVenues(account.venues)
    const own = account.customerId ? [account.customerId, accountName(account)] : [`account:${operatorId}`, accountName(account)]
    for (const venue of venues) {
      const [id, name] = venue.ownerCustomerId
        ? [venue.ownerCustomerId, venue.ownerName || venue.ownerCustomerId]
        : (admin ? [UNASSIGNED, 'No customer assigned'] : own)
      entry(id, name, operatorId).venues.push({ ...venue, operatorId })
    }
    if (admin) {
      // A customer without a venue can still be opened. An account that belongs to nobody has nothing to show.
      if ((account.customerId && account.customerStatus !== 'deactivated') || account.venuesUnavailable) entry(...own, operatorId).operatorId = operatorId
    } else if (!venues.length) {
      // Staff who work on an account as a whole, such as a Billing Admin.
      entry(found.has(own[0]) ? `account:${operatorId}` : own[0], own[1], operatorId)
    }
  }
  return [...found.values()]
    .map((customer) => ({ ...customer, venues: customer.venues.sort(byName) }))
    .sort((a, b) => (a.customerId === UNASSIGNED) - (b.customerId === UNASSIGNED) || byName(a, b))
}

/** The operator accounts that hold a customer's venues, or its own account when it has none. */
export function accountsOf(customer) {
  const ids = [...new Set((customer?.venues || []).map((venue) => venue.operatorId))]
  return ids.length ? ids : [customer?.operatorId || '']
}

/** Whether a venue read from an account belongs under this customer. Accounts can hold several customers' venues. */
export function belongsTo(customer, venue) {
  if (!customer || customer.customerId.startsWith('account:')) return true
  return venue.ownerCustomerId === customer.customerId || customer.venues.some((row) => row.venueId === venue.venueId)
}

/** The customer to open: the one asked for, the one used last, the one in the caller's own account, then the first. */
export function pickCustomer(customers, { requested = '', stored = '', home = '' } = {}) {
  for (const id of [requested, stored]) {
    const found = id && customers.find((customer) => customer.customerId === id)
    if (found) return found
  }
  return customers.find((customer) => home && accountsOf(customer).includes(home)) || customers[0] || null
}

export function pickVenue(venues, { requested = '', stored = '', defer = false } = {}) {
  for (const id of [requested, stored]) {
    const found = id && venues.find((venue) => venue.venueId === id)
    if (found) return found
  }
  return defer ? null : venues[0] || null
}

/**
 * One customer and one venue: both are plain text. One customer and several venues: only the venue can be
 * chosen. Several customers: both are chosen together.
 */
export function selectorMode({ customers = [], venues = [], showVenue = true } = {}) {
  if (customers.length > 1) return 'customer'
  if (showVenue && venues.length > 1) return 'venue'
  return 'fixed'
}

/**
 * Customers that match the search, each with the venues to list under it. A match on the customer keeps
 * every venue. A match on a venue keeps only the venues that match.
 */
export function searchScopes(customers, query) {
  const needle = String(query || '').trim().toLowerCase()
  if (!needle) return customers
  return customers.flatMap((customer) => {
    if (text(customer.name).includes(needle)) return [customer]
    const venues = searchVenues(customer.venues, needle)
    return venues.length ? [{ ...customer, venues, venueMatch: true }] : []
  })
}

export function searchVenues(venues, query) {
  const needle = String(query || '').trim().toLowerCase()
  if (!needle) return venues
  return venues.filter((venue) => text(venue.name, venue.formattedAddress, venue.venueId).includes(needle))
}

export const RECENT_LIMIT = 5

export function addRecent(list, entry) {
  const rest = (Array.isArray(list) ? list : []).filter((row) => row.customerId !== entry.customerId || row.venueId !== entry.venueId)
  return [entry, ...rest].slice(0, RECENT_LIMIT + 1)
}

/** Recent choices the caller can still open, without the one that is open now. */
export function recentChoices(list, customers, current) {
  return (Array.isArray(list) ? list : []).flatMap((entry) => {
    if (entry.customerId === current.customerId && entry.venueId === current.venueId) return []
    const customer = customers.find((row) => row.customerId === entry.customerId)
    const venue = customer?.venues.find((row) => row.venueId === entry.venueId)
    return venue ? [{ customer, venue }] : []
  }).slice(0, RECENT_LIMIT)
}
