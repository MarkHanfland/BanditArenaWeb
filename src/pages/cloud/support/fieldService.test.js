import assert from 'node:assert/strict'
import test from 'node:test'
import { fitsPart, nextStatuses, statusLabel, windowBody } from './fieldService.js'

test('G-220: each record offers only its forward steps', () => {
  assert.deepEqual(nextStatuses('ticket', 'open'), ['in_progress', 'waiting', 'resolved'])
  assert.deepEqual(nextStatuses('ticket', 'closed'), [])
  assert.deepEqual(nextStatuses('rma', 'received'), ['replaced', 'closed'])
  assert.deepEqual(nextStatuses('partsOrder', 'received'), ['fulfilled'])
  assert.deepEqual(nextStatuses('window', 'in_progress'), ['completed'])
  assert.deepEqual(nextStatuses('unknown', 'open'), [])
  assert.equal(statusLabel('fulfilled'), 'Fitted')
})

test('G-220: fitting a part is the RMA replaced step and the parts order fulfilled step', () => {
  assert.equal(fitsPart('rma', 'replaced'), true)
  assert.equal(fitsPart('partsOrder', 'fulfilled'), true)
  assert.equal(fitsPart('rma', 'closed'), false)
})

test('G-220: a maintenance window needs a treadmill and an end after its start', () => {
  assert.equal(windowBody({}).error, 'Enter the treadmill')
  assert.equal(windowBody({ instanceId: 'm1', startsAt: '2027-01-02T10:00', endsAt: '2027-01-02T09:00' }).error,
    'The window must end after it starts')
  const { body } = windowBody({ instanceId: ' m1 ', startsAt: '2027-01-02T10:00:00Z', endsAt: '2027-01-02T12:00:00Z', ticketId: 't-1' })
  assert.equal(body.instanceId, 'm1')
  assert.equal(body.lockOnStart, true)
  assert.equal(body.ticketId, 't-1')
  assert.equal(body.endsAt, '2027-01-02T12:00:00.000Z')
})
