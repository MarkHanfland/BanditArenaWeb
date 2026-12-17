import test from 'node:test'
import assert from 'node:assert/strict'
import { safetyFormFromVenue, safetyPatch, speedInMph, speedProblem } from './venueSafety.js'

test('SAFE-015 / CFG-012: a venue without values shows staff only, 3 seconds, and no limit', () => {
  const form = safetyFormFromVenue({ maxPlayerSpeedMps: null })
  assert.deepEqual(form, { safetyStopReset: 'operator', safetyStopResetHoldSeconds: 3, maxPlayerSpeedMps: '' })
  assert.deepEqual(safetyPatch(form, {}), {})
  assert.equal(safetyFormFromVenue({ safetyStopReset: 'anyone' }).safetyStopReset, 'operator')
})

test('SAFE-015 / CFG-012: only changed values are sent, and a cleared speed is sent as null', () => {
  const venue = { safetyStopReset: 'player_or_operator', safetyStopResetHoldSeconds: 5, maxPlayerSpeedMps: 2.5 }
  const form = safetyFormFromVenue(venue)
  assert.deepEqual(safetyPatch(form, venue), {})
  assert.deepEqual(safetyPatch({ ...form, maxPlayerSpeedMps: ' ' }, venue), { maxPlayerSpeedMps: null })
  assert.deepEqual(safetyPatch({ ...form, safetyStopResetHoldSeconds: 8 }, venue), { safetyStopResetHoldSeconds: 8 })
})

test('CFG-012: a speed below the minimum or not a number is explained', () => {
  assert.equal(speedProblem(''), '')
  assert.equal(speedProblem('0.5'), '')
  for (const bad of ['0', '0.4', '-1', 'fast']) assert.match(speedProblem(bad), /0\.5 m\/s or more/)
  assert.equal(speedInMph('2'), '4.5 mph')
  assert.equal(speedInMph('0.1'), '')
})
