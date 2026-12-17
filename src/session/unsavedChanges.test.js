import assert from 'node:assert/strict'
import test from 'node:test'
import { mayLeavePage, setUnsavedChanges } from './unsavedChanges.js'

test('leaving asks only while something is not saved, and a no keeps it', () => {
  let asked = 0
  let answer = false
  const listeners = new Set()
  globalThis.window = {
    confirm: () => { asked += 1; return answer },
    addEventListener: (type) => listeners.add(type),
    removeEventListener: (type) => listeners.delete(type),
  }
  try {
    assert.equal(mayLeavePage(), true)
    assert.equal(asked, 0)
    setUnsavedChanges(true)
    assert.ok(listeners.has('beforeunload'))
    assert.equal(mayLeavePage(), false)
    answer = true
    assert.equal(mayLeavePage(), true)
    assert.equal(mayLeavePage(), true)
    assert.equal(asked, 2)
    assert.equal(listeners.size, 0)
  } finally {
    delete globalThis.window
  }
})
