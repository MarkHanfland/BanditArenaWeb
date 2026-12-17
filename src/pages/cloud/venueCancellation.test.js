import test from 'node:test'
import assert from 'node:assert/strict'
import { cancellationFormFromVenue, cancellationPatch, hoursProblem, lateCostText } from './venueCancellation.js'

test('CFG-013: the form shows the cloud defaults and refuses hours outside 1 to 168', () => {
  assert.deepEqual(cancellationFormFromVenue(null), { playerCancelUntil: 'day_before', individualHoldHours: '24', groupLateHours: '24', groupAcceptHours: '24' })
  for (const value of ['', '0', '169', '1.5', '-2', 'x']) assert.notEqual(hoursProblem(value), '', value)
  for (const value of ['1', '168', ' 24 ']) assert.equal(hoursProblem(value), '', value)
})

test('CFG-013: only changed policy values are sent', () => {
  const venue = { reservationPolicy: { playerCancelUntil: 'staff_only', individualHoldHours: 12, groupAcceptHours: 48 } }
  const form = cancellationFormFromVenue(venue)
  assert.deepEqual(cancellationPatch(form, venue), {})
  assert.deepEqual(cancellationPatch({ ...form, individualHoldHours: '6', playerCancelUntil: 'start_time' }, venue), {
    reservationPolicy: { individualHoldHours: 6, playerCancelUntil: 'start_time' },
  })
  // The group's late hours and how long an invitation is held are two settings.
  assert.equal(form.groupLateHours, '48')
  assert.deepEqual(cancellationPatch({ ...form, groupLateHours: '6' }, venue), { reservationPolicy: { groupLateHours: 6 } })
})

test('CFG-013: the late cost says what the venue really keeps', () => {
  assert.match(lateCostText('10.00', 'pay_in_full'), /\$10\.00/)
  assert.match(lateCostText('', 'pay_in_full'), /full price/)
  assert.match(lateCostText('0.00', 'card_on_file'), /nothing/)
  assert.match(lateCostText('10.00', 'deposit', false), /venue collects/)
})
