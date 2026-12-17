import test from 'node:test'
import assert from 'node:assert/strict'
import { safetyStopConfirmCopy } from './safetyStopConfirm.js'

test('safety stop confirm copy distinguishes one machine from stop-all', () => {
  const one = safetyStopConfirmCopy({ scope: 'machine', targetLabel: 'TR-01 Alpha' })
  assert.match(one.title, /TR-01 Alpha/)
  assert.equal(one.confirmLabel, 'Safety Stop')
  const all = safetyStopConfirmCopy({ scope: 'all' })
  assert.equal(all.title, 'Stop all machines?')
  assert.equal(all.confirmLabel, 'Stop All Machines')
})
