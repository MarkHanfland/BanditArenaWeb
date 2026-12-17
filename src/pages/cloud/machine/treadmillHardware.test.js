import test from 'node:test'
import assert from 'node:assert/strict'
import { canSeeHardwareIdentity, glbAssetPath, hardwareView, riderEnvelope } from './treadmillHardware.js'

test('the certified envelope is the published height and weight', () => {
  assert.deepEqual(riderEnvelope(), { height: `4'11" – 6'7"`, weight: '330 lb' })
})

test('the glb path is the model and revision', () => {
  assert.equal(glbAssetPath('bandit-arena-core', 'rev-2.4'), '/models/bandit-arena-core/rev-2.4.glb')
})

test('hardware view uses a signed GLB url and does not invent a console CDN path', () => {
  const empty = hardwareView({ machine: { model: 'BanditArena-Core' } })
  assert.equal(empty.model.glb, '')
  const signed = hardwareView({
    machine: { model: 'BanditArena-Core' },
    modelGlbUrl: 'https://example.com/signed.glb',
  })
  assert.equal(signed.model.glb, 'https://example.com/signed.glb')
})

test('a retired Alpha identity is shown as Core', () => {
  const view = hardwareView({
    machine: { productId: 'product-demo-treadmill', model: 'BanditArena-Alpha' },
  })
  assert.equal(view.model.name, 'Bandit Arena Core')
  assert.equal(view.model.modelId, 'BanditArena-Core')
})

test('core product id shows the Core display name', () => {
  const view = hardwareView({
    machine: { productId: 'bandit-arena-core', model: 'BanditArena-Core' },
  })
  assert.equal(view.model.name, 'Bandit Arena Core')
})

test('a clear gate with a measured rider is Ready', () => {
  const view = hardwareView({
    machine: { safetyLatched: false, trackingConfidence: 0.94, trackingFresh: true, lowConfidenceThreshold: 0.33, tread: { diameter_meters: 2.8 } },
    sample: { user: { pos: { x: 0.1, y: -0.2 }, dist: 0.22, heightM: 1.8, status: 1 }, tread: { tilt: { x: 1.2, y: -0.4 }, state: 'USER_STANDBY' } },
  })
  assert.equal(view.gate.label, 'Ready')
  assert.equal(view.gate.tracking, '0.94 / ≥ 0.33 min')
  assert.equal(view.gate.latch, 'Clear')
  assert.match(view.gate.height, /Within Limits/)
  assert.match(view.gate.boundary, /Inside Safe Zone/)
  assert.equal(view.mechanics.roll, '1.2°')
  assert.equal(view.mechanics.tiltLimit, '±8.0°')
})

test('a latched stop blocks the gate', () => {
  const view = hardwareView({
    machine: { safetyLatched: true, trackingConfidence: 0.94, trackingFresh: true, tread: { diameter_meters: 2.8 } },
    sample: { user: { pos: { x: 0, y: 0 }, dist: 0, heightM: 1.8 } },
  })
  assert.equal(view.gate.label, 'Blocked: Safety Stop Latched')
  assert.equal(view.gate.latch, 'Latched')
})

test('low tracking, a short rider, and a boundary breach each block', () => {
  const low = hardwareView({
    machine: { trackingConfidence: 0.2, trackingFresh: true, lowConfidenceThreshold: 0.33, tread: { diameter_meters: 2.8 } },
    sample: { user: { pos: { x: 0, y: 0 }, dist: 0.1, heightM: 1.7 } },
  })
  assert.equal(low.gate.label, 'Blocked: Tracking Confidence Low')
  const short = hardwareView({
    machine: { trackingConfidence: 0.9, trackingFresh: true, tread: { diameter_meters: 2.8 } },
    sample: { user: { pos: { x: 0, y: 0 }, dist: 0.1, heightM: 1.2 } },
  })
  assert.equal(short.gate.label, 'Blocked: Measured Height Outside Model')
  const outside = hardwareView({
    machine: { trackingConfidence: 0.9, trackingFresh: true, tread: { diameter_meters: 2.8 } },
    sample: { user: { pos: { x: 1.6, y: 0.2 }, dist: 1.61, heightM: 1.8 } },
  })
  assert.equal(outside.gate.label, 'Blocked: Rider Outside Boundary')
})

test('an empty deck is unoccupied and not reported as ready', () => {
  const view = hardwareView({
    machine: { trackingConfidence: 0.8, trackingFresh: true, tread: { diameter_meters: 2.8 } },
    sample: { tread: { state: 'USER_STANDBY' } },
  })
  assert.equal(view.gate.height, 'Unoccupied')
  assert.equal(view.gate.label, 'Blocked: Unoccupied')
})

test('missing sensors stay unreported instead of a green ready pill', () => {
  const view = hardwareView({ machine: {}, sample: { user: { pos: { x: 0, y: 0 }, dist: 0.1 } } })
  assert.equal(view.gate.label, 'Not reported')
  assert.equal(view.gate.tracking, 'Not reported')
  assert.equal(view.mechanics.rpm, 'Not reported')
  assert.equal(view.mechanics.pressure, 'Not reported')
  assert.equal(view.optical.storageLabel, 'Not reported')
})

test('serial and calibration stay hidden unless the caller is an admin role', () => {
  const machine = { computeSerialNumber: 'ASSY-1', instanceId: 'instance-1', model: 'Bandit Omni', cameras: { calibratedAt: '2026-12-01' } }
  const hidden = hardwareView({ machine, showIdentity: false })
  const shown = hardwareView({ machine, showIdentity: true })
  assert.equal(hidden.model.serial, '')
  assert.equal(hidden.optical.calibration, '')
  assert.equal(shown.model.serial, 'ASSY-1')
  assert.equal(shown.optical.calibration, '2026-12-01')
  assert.equal(canSeeHardwareIdentity(['bandit-front-desk']), false)
  assert.equal(canSeeHardwareIdentity(['bandit-technician']), true)
})

test('camera services report how many are synced', () => {
  const view = hardwareView({
    services: [
      { serviceName: 'Camera_Simulator', running: true, hasHeartbeat: true },
      { serviceName: 'KinectCameraDriver', running: false, hasHeartbeat: false },
      { serviceName: 'Safety', running: true, hasHeartbeat: true },
    ],
  })
  assert.equal(view.optical.cameras, '1/2 Cameras')
})
