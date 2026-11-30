import test from 'node:test'
import assert from 'node:assert/strict'
import { treadmillStateInfo, treadmillStatusForSession } from './treadmillState.js'

test('treadmillStateInfo maps standby and unknown', () => {
  assert.equal(treadmillStateInfo(5).label, 'Standby')
  assert.equal(treadmillStateInfo(null).label, 'Unknown')
  assert.equal(treadmillStateInfo('USER_STANDBY').label, 'Standby')
  assert.equal(treadmillStateInfo('SAFETY_STOP').color, 'error')
  assert.equal(treadmillStateInfo('NOT_A_STATE').label, 'Unknown')
  assert.equal(treadmillStatusForSession('USER_STANDBY', { sessionActive: false }).label, 'Standby')
})

test('without a Player session, a missing state shows Offline and standby stays Standby', () => {
  assert.equal(treadmillStatusForSession(null, { sessionActive: false }).label, 'Offline')
  assert.equal(treadmillStatusForSession(5, { sessionActive: false }).label, 'Standby')
  assert.equal(treadmillStatusForSession(2, { sessionActive: true }).label, 'Operating')
})
