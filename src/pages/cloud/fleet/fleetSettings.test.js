import assert from 'node:assert/strict'
import test from 'node:test'
import { alertRuleChange, inventoryLineChange, optionChange, presetChange } from './fleetSettings.js'

const model = { maxSpeedMps: 6, eligibility: { minHeightM: 1.5, maxHeightM: 2, maxWeightKg: 150, minAge: 8 } }
const unchanged = { maxSpeedMps: 6, minHeightM: 1.5, maxHeightM: 2, maxWeightKg: 150, minAge: 8 }

test('G-220: a preset version sends only what changed', () => {
  assert.equal(presetChange(model, unchanged).error, 'Nothing changed')
  assert.deepEqual(presetChange(model, { ...unchanged, maxSpeedMps: '5.5' }).body, { maxSpeedMps: 5.5 })
  assert.deepEqual(presetChange(model, { ...unchanged, minAge: '10.4', maxWeightKg: '' }).body, { eligibility: { minAge: 10 } })
  assert.equal(presetChange(model, { ...unchanged, maxHeightM: 'tall' }).error, 'maxHeightM must be a number')
})

test('G-220: an option edit sends one option with a default among its values', () => {
  const m = { options: { dropDeck: { values: ['none', 'fitted'], default: 'none' } } }
  assert.equal(optionChange(m, { name: 'dropDeck', values: 'none, fitted', default: 'none' }).error, 'Nothing changed')
  assert.deepEqual(optionChange(m, { name: 'dropDeck', values: 'none, fitted, raised', default: 'fitted' }).body,
    { options: { dropDeck: { values: ['none', 'fitted', 'raised'], default: 'fitted' } } })
  assert.deepEqual(optionChange(m, { name: 'rail', values: 'left,right,left', default: '' }).body,
    { options: { rail: { values: ['left', 'right'], default: 'left' } } })
  assert.match(optionChange(m, { name: 'rail', values: 'left', default: 'up' }).error, /default must be one of/)
  assert.match(optionChange(m, { name: '9 bad', values: 'a' }).error, /Option name/)
  assert.match(optionChange(m, { name: 'rail', values: ' , ' }).error, /at least one value/)
})

test('G-220: an alert rule edit sends only what changed', () => {
  const rule = { name: 'Hot motor', threshold: 80, severity: 'warning', enabled: true }
  const form = { name: 'Hot motor', threshold: '80', severity: 'warning', enabled: true }
  assert.equal(alertRuleChange(rule, form).error, 'Nothing changed')
  assert.deepEqual(alertRuleChange(rule, { ...form, enabled: false }).body, { enabled: false })
  assert.deepEqual(alertRuleChange(rule, { ...form, threshold: '', severity: 'critical' }).body, { threshold: null, severity: 'critical' })
  assert.equal(alertRuleChange(rule, { ...form, threshold: 'hot' }).error, 'Threshold must be a number')
  assert.equal(alertRuleChange(rule, { ...form, name: ' ' }).error, 'A rule needs a name')
})

test('G-220: an inventory line edit sends only what changed', () => {
  const item = { serialNumber: 'SN1', configValue: null, status: 'installed' }
  assert.equal(inventoryLineChange(item, { serialNumber: 'SN1', configValue: '', status: 'installed' }).error, 'Nothing changed')
  assert.deepEqual(inventoryLineChange(item, { serialNumber: ' SN2 ', configValue: '', status: 'faulty' }).body, { serialNumber: 'SN2', status: 'faulty' })
  assert.match(inventoryLineChange(item, { serialNumber: 'SN1', status: 'lost' }).error, /Status must be one of/)
})
