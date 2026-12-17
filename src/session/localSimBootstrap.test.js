import assert from 'node:assert/strict'
import test from 'node:test'
import { bootstrapMediaForLocalSim } from './localSimBootstrap.js'

test('lab-sim runs every catalog title as deterministic CameraSimulator', () => {
  const boot = bootstrapMediaForLocalSim(
    { mediaId: 'media-new-york-2070', name: 'New York', testMedia: false },
    'lab-sim',
  )
  assert.deepEqual(boot, {
    testMedia: true,
    simulationMode: 'deterministic',
    deterministicConfig: 'Default',
    capabilities: ['simulation'],
  })
})

test('a named simulation title keeps its scene', () => {
  const boot = bootstrapMediaForLocalSim(
    {
      mediaId: 'media-sim-cut-scene',
      testMedia: true,
      simulationMode: 'deterministic',
      deterministicConfig: 'Cut Scene',
    },
    'lab-sim',
  )
  assert.equal(boot.deterministicConfig, 'Cut Scene')
  assert.equal(boot.simulationMode, 'deterministic')
})

test('a live-media profile is left alone', () => {
  assert.equal(
    bootstrapMediaForLocalSim({ mediaId: 'media-new-york-2070' }, 'venue-kinect'),
    null,
  )
})
