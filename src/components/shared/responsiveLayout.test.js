import assert from 'node:assert/strict'
import test from 'node:test'
import { MAIN_STAGE_SX, NAV_RAIL_SX, mediaDialogPaperSx } from './responsiveLayout.js'

test('nav rail is hidden on mobile and stays narrow enough for a 900 px stage', () => {
  assert.equal(NAV_RAIL_SX.display.xs, 'none')
  assert.equal(NAV_RAIL_SX.display.md, 'flex')
  assert.ok(900 - NAV_RAIL_SX.width.md >= 560)
  assert.ok(MAIN_STAGE_SX.minWidth === 0)
})

test('media dialog paper uses dynamic viewport height bounds', () => {
  const sx = mediaDialogPaperSx('#111')
  assert.equal(sx.maxHeight.xs, '100dvh')
  assert.equal(sx.maxHeight.sm, '92dvh')
  assert.equal(sx.maxWidth.sm, 560)
})
