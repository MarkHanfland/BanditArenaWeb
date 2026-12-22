import assert from 'node:assert/strict'
import test from 'node:test'
import { canManageRosters, memberStatusLabel, rollupRows, rosterPlayers } from './organizations.js'

test('G-94: a member customer says where its link stands', () => {
  assert.equal(memberStatusLabel('pending'), 'Waiting for the customer to accept')
  assert.equal(memberStatusLabel('active'), 'Member')
  assert.equal(memberStatusLabel('ended'), 'Left')
})

test('G-94: rosters open only for an active member that shares Player data', () => {
  assert.equal(canManageRosters({ status: 'active', playerDataGranted: true }), true)
  assert.equal(canManageRosters({ status: 'active', playerDataGranted: false }), false)
  assert.equal(canManageRosters({ status: 'pending', playerDataGranted: true }), false)
  assert.equal(canManageRosters(null), false)
})

test('G-94: the roster editor lists the venue\'s Players by name, marking those not active', () => {
  const players = [
    { userId: 'u2', venueId: 'v1', name: 'Zoe', enrollmentState: 'active' },
    { userId: 'u1', venueId: 'v1', name: 'Ann', enrollmentState: 'pending' },
    { userId: 'u3', venueId: 'v2', name: 'Other venue', enrollmentState: 'active' },
    { userId: 'u4', venueId: 'v1', name: null, enrollmentState: 'active' },
  ]
  assert.deepEqual(rosterPlayers(players, 'v1'), [
    { userId: 'u1', name: 'Ann', active: false },
    { userId: 'u4', name: 'u4', active: true },
    { userId: 'u2', name: 'Zoe', active: true },
  ])
})

test('G-94: the roll-up shows each member and then the total', () => {
  const rows = rollupRows({
    tenants: [{ tenantId: 't1', name: 'Arena One', sessions: 4, reservations: 6, grossRevenue: 48, activeAgreements: 1, invoicedAmount: 120.5 }],
    total: { sessions: 4, reservations: 6, grossRevenue: 48, activeAgreements: 1, invoicedAmount: 120.5 },
  })
  assert.equal(rows.length, 2)
  assert.equal(rows[0].name, 'Arena One')
  assert.equal(rows[0].grossRevenue, '$48.00')
  assert.equal(rows[1].total, true)
  assert.equal(rows[1].invoicedAmount, '$120.50')
  assert.deepEqual(rollupRows({ tenants: [], total: {} }), [])
})
