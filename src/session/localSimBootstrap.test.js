import assert from 'node:assert/strict'
import test from 'node:test'
import { bootstrapMediaForLocalSim } from './localSimBootstrap.js'

test('FR-SW-CLOUD-004: a lab machine starts an ordinary title the way a real one does', () => {
  assert.equal(
    bootstrapMediaForLocalSim({ mediaId: 'media-new-york-2070', name: 'New York', testMedia: false }, 'lab-sim'),
    null,
  )
})

test('a simulation title without a scene of its own runs Default', () => {
  assert.deepEqual(bootstrapMediaForLocalSim(null, 'lab-sim', 'media-sim-deterministic'), {
    testMedia: true,
    simulationMode: 'deterministic',
    deterministicConfig: 'Default',
    capabilities: ['simulation'],
  })
})

test('a named simulation title keeps its scene', () => {
  const boot = bootstrapMediaForLocalSim(
    {
      mediaId: 'media-lab-fall',
      testMedia: true,
      simulationMode: 'deterministic',
      deterministicConfig: 'In-Place Fall Test',
    },
    'lab-sim',
  )
  assert.equal(boot.deterministicConfig, 'In-Place Fall Test')
  assert.equal(boot.simulationMode, 'deterministic')
})

test('a live-media profile is left alone', () => {
  assert.equal(
    bootstrapMediaForLocalSim({ mediaId: 'media-sim-deterministic' }, 'venue-kinect'),
    null,
  )
})
