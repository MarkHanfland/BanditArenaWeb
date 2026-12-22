import test from 'node:test'
import assert from 'node:assert/strict'

import {
  eventTypeLabel,
  messageLabel,
  normalizeSafetyTriggerKey,
  triggerLabel,
} from './safetyEventCopy.js'

test('maps canonical safety stop triggers to stable localization keys', () => {
  assert.equal(normalizeSafetyTriggerKey({ eventType: 'FALL_DETECTED' }), 'safety.trigger.fall_detected')
  assert.equal(normalizeSafetyTriggerKey({ eventType: 'BOUNDARY_VIOLATION' }), 'safety.trigger.boundary_breach')
  assert.equal(normalizeSafetyTriggerKey({ triggerCause: 'TRACKING_CONFIDENCE_TOO_LOW' }), 'safety.trigger.tracking_confidence_low')
  assert.equal(normalizeSafetyTriggerKey({ triggerCause: 'REMOTE_STOP' }), 'safety.trigger.remote_operator_stop')
  assert.equal(normalizeSafetyTriggerKey({ triggerCause: 'SENSOR_FAILURE' }), 'safety.trigger.sensor_or_service_failure')
})

test('formats safety stop copy with localized default English strings', () => {
  const event = { eventType: 'SAFETY_STOP', triggerCause: 'BOUNDARY_VIOLATION' }
  assert.equal(triggerLabel(event), 'Boundary breach')
  assert.equal(messageLabel(event), 'Safety stop latched - Boundary breach')
})

test('event type labels stay key-driven for future localization', () => {
  assert.equal(eventTypeLabel({ eventType: 'TREAD_EXIT' }), 'Tread Exit')
  assert.equal(eventTypeLabel({ eventType: 'LOW_CONFIDENCE' }), 'Low Confidence')
})

test('SW-101: a cloud latch reads with the cause the machine sent', () => {
  assert.equal(messageLabel({ eventType: 'SAFETY_STOP', triggerCause: 'FALL_DETECTED' }), 'Safety stop latched - Fall detected')
  assert.equal(triggerLabel({ eventType: 'SAFETY_STOP', triggerCause: 'REMOTE_OPERATOR_STOP' }), 'Remote operator stop')
  assert.equal(triggerLabel({ eventType: 'SAFETY_STOP', triggerCause: 'TIMING_BUDGET_EXCEEDED' }), 'Safety check ran too slowly')
})
