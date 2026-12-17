import test from 'node:test'
import assert from 'node:assert/strict'
import { UNASSIGNED, buildDirectory, changedFields, deactivationText, filterCustomers } from './accountsDirectory.js'
import { setUpCustomer } from './setUpCustomer.js'

const lists = {
  customers: [
    { customerId: 'c1', name: 'Zed Parks' }, { customerId: 'c2', name: 'Mall' }, { customerId: 'c3', name: 'Old', status: 'deactivated' }, { customerId: 'c4', name: 'Shut' },
  ],
  operators: [
    { operatorId: 'o1', name: 'Zed Parks', customerId: 'c1', customerName: 'Zed Parks', venues: [
      { venueId: 'v1', name: 'Pier', ownerCustomerId: 'c1' }, { venueId: 'v2', name: 'Closed pier', status: 'deactivated', ownerCustomerId: 'c1' },
      { venueId: 'v3', name: 'Atrium', ownerCustomerId: 'c2' },
    ] },
    { operatorId: 'o4', name: 'Shut', customerId: 'c4', status: 'deactivated', venues: [] },
    { operatorId: 'o5', name: 'Loose ends', venues: [{ venueId: 'v5', name: 'Nobody' }] },
  ],
}
const directory = buildDirectory(lists)
const find = (id, from = directory) => from.find((c) => c.customerId === id)

test('each customer lists its own venues, and a venue run by someone else says who operates it', () => {
  assert.deepEqual(directory.map((c) => [c.name, c.venues.map((v) => v.name), c.openVenues]), [
    ['Mall', ['Atrium'], 1], ['Old', [], 0], ['Shut', [], 0], ['Zed Parks', ['Closed pier', 'Pier'], 1], ['No customer assigned', ['Nobody'], 1],
  ])
  assert.equal(find('c2').venues[0].operatedBy, 'Zed Parks')
  assert.equal(find('c2').venues[0].operatorId, 'o1')
  assert.deepEqual(find('c1').venues.map((v) => v.operatedBy), ['', ''])
  assert.equal(find(UNASSIGNED).venues[0].operatedBy, 'Loose ends')
})

test('a customer whose account is closed is shown as deactivated, so it can be opened again', () => {
  assert.equal(find('c4').status, 'deactivated')
  assert.equal(find('c1').status, 'active')
})

test('a customer list that failed to load still shows the customers of the venues', () => {
  const partial = buildDirectory({ operators: lists.operators.map((o) => ({ ...o, venues: o.venues.map((v) => ({ ...v, ownerName: v.ownerCustomerId === 'c2' ? 'Mall' : '' })) })) })
  assert.equal(find('c2', partial).name, 'Mall')
  assert.equal(find('c2', partial).unknown, true)
  assert.equal(find('c1', partial).name, 'Zed Parks')
})

test('search finds a customer by name or venue, inside the chosen status', () => {
  const names = (options) => filterCustomers(directory, options).map((c) => c.name)
  assert.deepEqual(names({}), ['Mall', 'Zed Parks', 'No customer assigned'])
  assert.deepEqual(names({ query: 'zed' }), ['Zed Parks'])
  assert.deepEqual(filterCustomers(directory, { query: 'atrium' }).map((c) => [c.name, c.matchedVenues]), [['Mall', ['Atrium']]])
  // A customer with a closed venue is listed, so the venue can be reactivated.
  assert.deepEqual(names({ status: 'deactivated' }), ['Old', 'Shut', 'Zed Parks'])
  assert.equal(names({ status: 'all' }).length, 5)
})

test('a deactivation says what closes, and who keeps access when the account stays open', () => {
  const alone = deactivationText('customers', 'Mall', { activeVenues: 1, machines: 2, upcomingBookings: 0, staff: 3, staysOpenFor: [] })
  assert.match(alone.lead, /all of its staff lose access/)
  assert.deepEqual(alone.facts, ['1 active venue', '2 machines', '0 upcoming bookings', '3 staff members'])
  assert.equal(alone.note, '')
  assert.match(deactivationText('venues', 'Pier', { upcomingBookings: 2 }).note, /cancelled and refunded in full, and the players are told/)
  const shared = deactivationText('customers', 'Zed Parks', { activeVenues: 1, staysOpenFor: [{ venueId: 'v3', name: 'Atrium' }] })
  assert.match(shared.lead, /Its staff keep access to the venues it operates for other customers: Atrium/)
  assert.match(deactivationText('venues', 'Pier', { staff: 1 }).facts[2], /1 staff member assigned to this venue/)
})

test('an edit sends only what changed', () => {
  const venue = { name: 'East', timezone: 'America/Chicago', ownerCustomerId: null }
  assert.deepEqual(changedFields(venue, { name: 'East side', timezone: 'America/Chicago', ownerCustomerId: '' }), { name: 'East side' })
})

const form = {
  customerName: ' Acme ', billingEmail: '', timezone: 'America/Denver',
  venueName: 'Acme One', address: '', policyProfile: 'theme_park', ownerEmail: 'Owner@Acme.example',
}

function fakeApi(failOnce = '') {
  const calls = []
  const answer = (step, data) => async (body, options) => {
    calls.push([step, body, options])
    if (failOnce === step) { failOnce = ''; return { data: null, error: 'No' } }
    return { data, error: null }
  }
  return {
    calls,
    createCustomer: answer('customer', { customer: { customerId: 'c9' } }),
    createOperator: answer('account', { operator: { operatorId: 'o9' } }),
    createVenue: answer('venue', { venue: { venueId: 'v9' } }),
    createStaffInvitation: answer('invitation', { email: { status: 'sent' } }),
  }
}

test('a new customer gets its account, venue, and invitation in order', async () => {
  const api = fakeApi()
  const result = await setUpCustomer(form, api)
  assert.equal(result.failed, null)
  assert.deepEqual(api.calls.map(([step]) => step), ['customer', 'account', 'venue', 'invitation'])
  assert.deepEqual(api.calls[1][1], { name: 'Acme', customerId: 'c9', timezone: 'America/Denver' })
  assert.deepEqual(api.calls[2].slice(1), [
    { name: 'Acme One', ownerCustomerId: 'c9', timezone: 'America/Denver', policyProfile: 'theme_park' }, { tenant: 'o9' },
  ])
  assert.deepEqual(api.calls[3].slice(1), [
    { email: 'owner@acme.example', role: 'account-owner', scopeType: 'tenant', scopeId: 'o9' }, { tenant: 'o9' },
  ])
})

test('trying again after a failure creates nothing twice, and the invitation can be left for later', async () => {
  for (const step of ['account', 'venue']) {
    const api = fakeApi(step)
    const first = await setUpCustomer({ ...form, ownerEmail: '' }, api)
    assert.equal(first.failed, step)
    const second = await setUpCustomer({ ...form, ownerEmail: '' }, api, first.done)
    assert.equal(second.failed, null)
    assert.deepEqual(api.calls.map(([name]) => name).filter((name) => name !== step), ['customer', 'account', 'venue'].filter((name) => name !== step))
    assert.equal(api.calls.filter(([name]) => name === step).length, 2)
  }
})
