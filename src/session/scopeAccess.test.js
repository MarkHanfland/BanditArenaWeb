import test from 'node:test'
import assert from 'node:assert/strict'
import {
  UNASSIGNED, accountsOf, addRecent, belongsTo, customersFrom, pickCustomer, pickVenue, recentChoices, searchScopes, selectorMode,
} from './scopeAccess.js'

const venue = (venueId, name, ownerCustomerId, ownerName, extra = {}) => ({ venueId, name, status: 'active', ownerCustomerId, ownerName, ...extra })
const ACCOUNTS = [
  // Bravo runs its own pier and a hall that Alpha owns.
  { operatorId: 'op-b', name: 'Bravo', customerId: 'bravo', customerName: 'Bravo', venues: [venue('v3', 'Pier', 'bravo', 'Bravo'), venue('v4', 'Hall', 'alpha', 'Alpha')] },
  { operatorId: 'op-a', name: 'Alpha', customerId: 'alpha', customerName: 'Alpha', venues: [venue('v2', 'West', 'alpha', 'Alpha'), venue('v1', 'East', 'alpha', 'Alpha'), venue('v0', 'Closed', 'alpha', 'Alpha', { status: 'deactivated' })] },
  { operatorId: 'op-c', name: 'Closed', customerId: 'closed', customerName: 'Closed', status: 'deactivated', venues: [venue('v9', 'Gone', 'closed', 'Closed')] },
  { operatorId: 'op-n', name: 'New', customerId: 'new', customerName: 'New', venues: [] },
  { operatorId: 'op-x', name: 'Loose ends', venues: [venue('v8', 'Nobody', null, '')] },
]
const customers = customersFrom(ACCOUNTS, { admin: true })
const shape = (list) => list.map((c) => [c.name, c.venues.map((v) => v.name)])

test('venues are listed under the customer that owns them, whoever operates them', () => {
  assert.deepEqual(shape(customers), [
    ['Alpha', ['East', 'Hall', 'West']], ['Bravo', ['Pier']], ['New', []], ['No customer assigned', ['Nobody']],
  ])
  assert.deepEqual(accountsOf(customers[0]), ['op-a', 'op-b'])
  assert.deepEqual(accountsOf(customers[2]), ['op-n'])
})

test('staff never see an operator account as a choice, or venues without an owner as a customer of their own', () => {
  // The owner of Bravo works for Bravo, at a venue of each customer.
  assert.deepEqual(shape(customersFrom([ACCOUNTS[0]])), [['Alpha', ['Hall']], ['Bravo', ['Pier']]])
  // A Billing Admin has no venues, and sees the customer.
  assert.deepEqual(shape(customersFrom([{ ...ACCOUNTS[1], venues: [] }])), [['Alpha', []]])
  // With no owner on record, staff see the name of the account they work in.
  assert.deepEqual(shape(customersFrom([ACCOUNTS[4]])), [['Loose ends', ['Nobody']]])
})

test('a venue read from a shared account is kept only under its own customer', () => {
  assert.equal(belongsTo(customers[1], { venueId: 'v4', ownerCustomerId: 'alpha' }), false)
  assert.equal(belongsTo(customers[0], { venueId: 'v4', ownerCustomerId: 'alpha' }), true)
  assert.equal(belongsTo(customers[3], { venueId: 'v8', ownerCustomerId: null }), true)
  assert.equal(belongsTo(null, { venueId: 'v8' }), true)
})

test('the control follows what the person can open', () => {
  const one = [customers[0]]
  assert.equal(selectorMode({ customers: one, venues: [one[0].venues[0]] }), 'fixed')
  assert.equal(selectorMode({ customers: one, venues: one[0].venues }), 'venue')
  assert.equal(selectorMode({ customers, venues: customers[1].venues }), 'customer')
  // Billing covers every venue, so there is no venue to choose.
  assert.equal(selectorMode({ customers: one, venues: one[0].venues, showVenue: false }), 'fixed')
  assert.equal(selectorMode({}), 'fixed')
})

test('the customer opened is the requested one, then the last used, then the one in the own account, then the first', () => {
  assert.equal(pickCustomer(customers, { requested: 'bravo', stored: 'alpha' }).customerId, 'bravo')
  assert.equal(pickCustomer(customers, { stored: 'bravo', home: 'op-a' }).customerId, 'bravo')
  assert.equal(pickCustomer(customers, { stored: 'closed', home: 'op-n' }).customerId, 'new')
  assert.equal(pickCustomer(customers, { home: 'nowhere' }).customerId, 'alpha')
  assert.equal(pickCustomer([], {}), null)
  assert.equal(customers[3].customerId, UNASSIGNED)
})

test('a venue of another customer is never carried over', () => {
  assert.equal(pickVenue(customers[0].venues, { stored: 'v3' }).venueId, 'v1')
  assert.equal(pickVenue(customers[0].venues, { stored: 'v3', defer: true }), null)
  assert.equal(pickVenue([], { requested: 'v3' }), null)
})

test('one search finds a customer or a venue', () => {
  assert.deepEqual(shape(searchScopes(customers, 'west')), [['Alpha', ['West']]])
  assert.equal(searchScopes(customers, 'alp')[0].venues.length, 3)
  assert.equal(searchScopes(customers, 'gone').length, 0)
})

test('recent choices leave out the open one and anything no longer available', () => {
  let recent = []
  for (const [customerId, venueId] of [['alpha', 'v0'], ['closed', 'v9'], ['bravo', 'v3'], ['alpha', 'v2'], ['bravo', 'v3'], ['alpha', 'v1']]) {
    recent = addRecent(recent, { customerId, venueId })
  }
  assert.deepEqual(recentChoices(recent, customers, { customerId: 'alpha', venueId: 'v1' }).map((r) => r.venue.venueId), ['v3', 'v2'])
  assert.deepEqual(recentChoices(null, customers, {}), [])
})
