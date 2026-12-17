import test from 'node:test'
import assert from 'node:assert/strict'
import { actorLabel, dayRange, detailLines, eventLabel, grantState, keepFor, mergeOlder } from './auditLog.js'

test('events read as sentences, and an unknown one still reads as words', () => {
  assert.equal(eventLabel('audit.erasure'), "Erased a Player's personal details")
  assert.equal(eventLabel('staff_invitation.create'), 'Staff invitation create')
  assert.equal(eventLabel(''), 'Unknown event')
})

test('the actor is named, including machines, integrations and Bandit support', () => {
  assert.equal(actorLabel({ type: 'staff', sub: 'id-1', username: 'ann@example.com' }), 'ann@example.com')
  assert.equal(actorLabel({ type: 'staff', sub: 'id-1' }), 'id-1')
  assert.equal(actorLabel({ type: 'device', sub: 'dev-1' }), 'Machine dev-1')
  assert.equal(actorLabel({ type: 'integration', integrationClientId: 'ic-1' }), 'Integration ic-1')
  assert.equal(actorLabel({ type: 'system' }), 'System')
  assert.match(actorLabel({ type: 'staff', username: 'sup@b.com', supportAccess: { ticketId: 'T-9' } }), /Bandit support, ticket T-9/)
})

test('details leave out empty values and keep nested ones', () => {
  assert.deepEqual(detailLines({ retentionDays: 45, reason: null, ids: ['a'] }), ['retention days: 45', 'ids: ["a"]'])
  assert.deepEqual(detailLines(null), [])
})

test('the chosen days cover the whole last day', () => {
  const { from, to } = dayRange('2026-12-01', '2026-12-01')
  assert.equal(Date.parse(to) - Date.parse(from), 24 * 3600 * 1000 - 1)
  assert.deepEqual(dayRange('', ''), {})
})

test('an older page does not repeat the boundary row', () => {
  assert.deepEqual(mergeOlder([{ auditId: 'a' }, { auditId: 'b' }], [{ auditId: 'b' }, { auditId: 'c' }]).map((r) => r.auditId), ['a', 'b', 'c'])
})

test('periods and support access read plainly', () => {
  assert.equal(keepFor(1095), '3 years')
  assert.equal(keepFor(365), '1 year')
  assert.equal(keepFor(90), '90 days')
  const now = Date.parse('2026-12-16T00:00:00Z')
  assert.equal(grantState({ status: 'active', expiresAt: '2026-12-17T00:00:00Z' }, now), 'Active')
  assert.equal(grantState({ status: 'active', expiresAt: '2026-12-15T00:00:00Z' }, now), 'Expired')
  assert.equal(grantState({ status: 'ended' }, now), 'Ended')
})
