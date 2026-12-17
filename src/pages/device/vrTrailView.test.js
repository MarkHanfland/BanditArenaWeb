import test from 'node:test'

import assert from 'node:assert/strict'

import { POSITION_HISTORY_MAX_DURATION_MS, VR_GRID_SPACING_M, smoothSvgPath } from './vrTrailView.js'



test('compat re-exports keep trail window and 1m grid', () => {

  assert.ok(POSITION_HISTORY_MAX_DURATION_MS > 0)

  assert.equal(VR_GRID_SPACING_M, 1)

})



test('compat smoothSvgPath is Catmull-Rom cubic', () => {

  const d = smoothSvgPath([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }])

  assert.match(d, / C /)

})


