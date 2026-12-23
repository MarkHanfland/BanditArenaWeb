import assert from 'node:assert/strict'
import test from 'node:test'
import { isMultiplayer, multiplayerProfileRows } from './multiplayerProfileView.js'

test('G-244: only a title for more than one Player shows group play', () => {
  assert.equal(isMultiplayer({ playerRange: { min: 1, max: 4 } }), true)
  assert.equal(isMultiplayer({ playerRange: { min: 1, max: 1 } }), false)
  assert.equal(isMultiplayer({}), false)
})

test('G-244: the profile reads in plain words and hides what does not apply', () => {
  const rows = multiplayerProfileRows({
    hostFailover: 'live', snapshotIntervalSec: 10, safetyPauseBehavior: 'pause_entire_group', rejoinWindowSec: 120,
    rejoinSpawnPolicy: 'last_checkpoint', allowLateJoin: true, allowReplacement: false, leaveScaling: 'bot_fill',
    roundMode: 'rounds', saveScope: 'player_only', groupCampaignSlots: 3, autosaveIntervalSec: 60,
    extensions: { 'acme.boats': {} },
  })
  const byLabel = Object.fromEntries(rows.map((row) => [row.label, row.value]))
  assert.equal(byLabel['If the host machine stops'], 'Another machine takes over at once')
  assert.equal(byLabel['Snapshot every'], undefined)
  assert.equal(byLabel['When a Player is paused for safety'], 'The whole group pauses')
  assert.equal(byLabel['Late join'], 'Yes')
  assert.equal(byLabel['Replace a Player'], 'No')
  assert.equal(byLabel['Group save slots'], undefined)
  assert.equal(byLabel['Autosave every'], '60 s')
  assert.equal(byLabel['Title extensions'], 'acme.boats')
  assert.deepEqual(multiplayerProfileRows(null), [])
})
