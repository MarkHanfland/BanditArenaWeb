import test from 'node:test'

import assert from 'node:assert/strict'

import {

  VR_GRID_SPACING_M,

  VR_POS_TAU_S,

  VR_TIP_DUP_EPS_PX,

  VR_VEL_TAU_S,

  VR_VIEW_SIZE_STEP_M,

  VR_VIEW_TAU_S,

  blendView,

  buildCatmullRomPath,

  computeTargetView,

  SmoothVRTracker,

} from './smoothVrTracker.js'



function mockEl(tag = 'path') {

  const attrs = new Map()

  const children = []

  return {

    tagName: tag,

    attrs,

    children,

    setAttribute(k, v) { attrs.set(k, String(v)) },

    getAttribute(k) { return attrs.get(k) },

    get firstChild() { return children[0] || null },

    removeChild(child) {

      const i = children.indexOf(child)

      if (i >= 0) children.splice(i, 1)

      return child

    },

    appendChild(child) {

      children.push(child)

      return child

    },

    nextElementSibling: null,

  }

}



function withDocument(fn) {

  const original = globalThis.document

  globalThis.document = {

    createElementNS: (_ns, name) => mockEl(name),

  }

  try {

    return fn()

  } finally {

    if (original) globalThis.document = original

    else delete globalThis.document

  }

}



test('buildCatmullRomPath emits cubic curves through turns', () => {

  const d = buildCatmullRomPath([

    { x: 0, y: 0 },

    { x: 10, y: 0 },

    { x: 10, y: 10 },

  ])

  assert.match(d, /^M /)

  assert.match(d, / C /)

  assert.ok(!d.includes(' L '))

})



test('buildCatmullRomPath handles one and two points', () => {

  assert.equal(buildCatmullRomPath([]), '')

  assert.match(buildCatmullRomPath([{ x: 1, y: 2 }]), /^M /)

  const two = buildCatmullRomPath([{ x: 0, y: 0 }, { x: 5, y: 0 }])

  assert.match(two, / C /)

})



test('grid spacing stays fixed at one meter', () => {

  assert.equal(VR_GRID_SPACING_M, 1)

})



test('blend time constants match guidance', () => {

  assert.ok(VR_VEL_TAU_S >= 0.15 && VR_VEL_TAU_S <= 0.25)

  assert.ok(VR_POS_TAU_S >= 0.2 && VR_POS_TAU_S <= 0.35)

  assert.ok(VR_VIEW_TAU_S >= 0.25 && VR_VIEW_TAU_S <= 0.4)

  assert.equal(VR_VIEW_SIZE_STEP_M, 0.5)

  assert.equal(VR_TIP_DUP_EPS_PX, 0.5)

})



test('speed/direction-only packets initialize hasFix from (0,0)', () => {

  withDocument(() => {

    const tracker = new SmoothVRTracker({

      pathEl: mockEl(),

      markerEl: mockEl(),

      haloEl: mockEl(),

      gridEl: mockEl(),

      getSize: () => ({ width: 400, height: 400 }),

    })

    assert.equal(tracker.hasFix, false)

    tracker.pushUpdate({ speed: 1.5, direction: 0, timestamp: 1000 })

    assert.equal(tracker.hasFix, true)

    assert.equal(tracker.renderPos.x, 0)

    assert.equal(tracker.renderPos.y, 0)

    tracker.update(1 / 60, 1016)

    assert.ok(tracker.renderPos.x > 0, 'dead-reckons after speed-only start')

  })

})



test('duplicate tip is not appended when coincident with last trail sample', () => {

  withDocument(() => {

    const pathEl = mockEl('path')

    const tracker = new SmoothVRTracker({

      pathEl,

      markerEl: mockEl(),

      haloEl: mockEl(),

      gridEl: mockEl(),

      getSize: () => ({ width: 400, height: 400 }),

      minSampleDistM: 0.001,

    })

    tracker.pushUpdate({ x: 0, y: 0, vx: 0, vy: 0, timestamp: 0 })

    // Force a trail sample at the exact render tip, then update with zero motion.

    tracker.trail = [{ x: 0, y: 0, time: 0 }]

    tracker.renderPos = { x: 0, y: 0 }

    tracker.targetPos = { x: 0, y: 0 }

    tracker.targetVel = { vx: 0, vy: 0 }

    tracker.currentVel = { vx: 0, vy: 0 }

    tracker.update(1 / 60, 16)

    const d = pathEl.getAttribute('d') || ''

    // Single point or two identical projected points should not create a collapsed C segment from a dup tip.

    // With one trail point and tip coincident, path is just M (no C from duplicate append).

    assert.ok(d.startsWith('M '))

    assert.equal(d.includes(' C '), false)

  })

})



test('computeTargetView quantizes view size to 0.5m steps', () => {

  const view = computeTargetView(

    [{ x: 0, y: 0 }, { x: 10.1, y: 0 }],

    { x: 10.1, y: 0 },

    400,

    400,

    0,

  )

  assert.equal(view.viewSize % VR_VIEW_SIZE_STEP_M, 0)

  assert.ok(view.viewSize >= 10.1)

})



test('blendView eases camera instead of snapping', () => {

  const a = computeTargetView([{ x: 0, y: 0 }], { x: 0, y: 0 }, 400, 400, 0)

  const b = computeTargetView([{ x: 0, y: 0 }, { x: 40, y: 0 }], { x: 40, y: 0 }, 400, 400, 0)

  const mid = blendView(a, b, 0.05, 0.3)

  assert.ok(mid.viewSize > a.viewSize && mid.viewSize < b.viewSize)

  assert.ok(mid.viewCenterX > a.viewCenterX && mid.viewCenterX < b.viewCenterX)

})



test('dead reckoning advances render between irregular packets without snapping', () => {

  withDocument(() => {

    const pathEl = mockEl('path')

    const markerEl = mockEl('circle')

    const haloEl = mockEl('circle')

    const gridEl = mockEl('g')

    const tracker = new SmoothVRTracker({

      pathEl,

      markerEl,

      haloEl,

      gridEl,

      getSize: () => ({ width: 400, height: 400 }),

    })



    tracker.pushUpdate({ x: 0, y: 0, vx: 1, vy: 0, timestamp: 1000 })

    const startX = tracker.renderPos.x

    for (let i = 0; i < 60; i += 1) {

      tracker.update(1 / 60, 1000 + ((i + 1) * 1000) / 60)

    }

    assert.ok(tracker.renderPos.x > startX + 0.5, 'should dead-reckon forward while waiting')



    const before = tracker.renderPos.x

    tracker.pushUpdate({ x: before - 0.05, y: 0, vx: 1, vy: 0, timestamp: 2100 })

    tracker.update(1 / 60, 2100 + 16)

    assert.ok(Math.abs(tracker.renderPos.x - before) < 0.2, 'correction is blended, not snapped')

    assert.ok(pathEl.getAttribute('d')?.includes('C') || pathEl.getAttribute('d')?.startsWith('M'))

    assert.ok(markerEl.getAttribute('cx'))

    // Batched grid: 3 path nodes

    assert.equal(gridEl.children.length, 3)

  })

})



test('velocity blend smoothly approaches a new target speed', () => {

  const tracker = new SmoothVRTracker({

    pathEl: mockEl(),

    markerEl: mockEl(),

    haloEl: mockEl(),

    gridEl: mockEl(),

    getSize: () => ({ width: 400, height: 400 }),

  })

  tracker.drawGrid = () => {}

  tracker.drawScaleBar = () => {}



  tracker.pushUpdate({ x: 0, y: 0, vx: 0, vy: 0, timestamp: 0 })

  tracker.pushUpdate({ x: 0, y: 0, vx: 2, vy: 0, timestamp: 100 })

  tracker.update(0.05, 150)

  const mid = tracker.currentVel.vx

  assert.ok(mid > 0 && mid < 2, 'velocity eases toward target')

  for (let i = 0; i < 40; i += 1) tracker.update(0.05, 200 + i * 50)

  assert.ok(Math.abs(tracker.currentVel.vx - 2) < 0.05)

})


