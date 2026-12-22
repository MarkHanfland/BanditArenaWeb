import assert from 'node:assert/strict'
import test from 'node:test'
import {
  IMPERSONATION_HEADER, SUPPORT_ACCESS_HEADER, endSupportSession, getSupportSession, startImpersonation, startSupportAccess,
  subscribeSupportSession, supportHeadersFor,
} from './supportSession.js'

const NOW = Date.parse('2026-12-21T12:00:00Z')
const LATER = '2026-12-21T12:15:00Z'

test('G-157: impersonation goes only on requests to that customer', () => {
  startImpersonation({ token: 'tok', operatorId: 'op-a', customerName: 'A', expiresAt: LATER })
  assert.deepEqual(supportHeadersFor('op-a', NOW), { [IMPERSONATION_HEADER]: 'tok' })
  assert.deepEqual(supportHeadersFor('op-b', NOW), {}, 'another customer is never recorded as impersonated')
  assert.deepEqual(supportHeadersFor(null, NOW), {})
  endSupportSession()
})

test('G-157: support access goes on every request while in use', () => {
  startSupportAccess({ grantId: 'sag-1', tenantId: 'op-a', ticketId: 't-1', expiresAt: LATER })
  assert.deepEqual(supportHeadersFor(null, NOW), { [SUPPORT_ACCESS_HEADER]: 'sag-1' })
  assert.equal(getSupportSession(NOW).operatorId, 'op-a')
  endSupportSession()
  assert.deepEqual(supportHeadersFor(null, NOW), {})
})

test('G-157: an expired session sends nothing', () => {
  startImpersonation({ token: 'tok', operatorId: 'op-a', expiresAt: LATER })
  const after = Date.parse(LATER) + 1
  assert.deepEqual(supportHeadersFor('op-a', after), {})
  assert.equal(getSupportSession(after), null)
  endSupportSession()
})

test('G-157: a session without a token, grant or end time is not started', () => {
  startImpersonation({ token: '', operatorId: 'op-a', expiresAt: LATER })
  startSupportAccess({ grantId: 'sag-1', tenantId: 'op-a' })
  assert.equal(getSupportSession(NOW), null)
})

test('G-157: listeners hear a start and an end', () => {
  const heard = []
  const stop = subscribeSupportSession((session) => heard.push(session ? session.kind : null))
  startSupportAccess({ grantId: 'sag-2', tenantId: 'op-b', expiresAt: LATER })
  endSupportSession()
  stop()
  assert.deepEqual(heard, ['support', null])
})
