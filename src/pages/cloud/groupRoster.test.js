import assert from 'node:assert/strict'
import test from 'node:test'
import { lateJoinMachines, memberStatusLabel, replaceableMachines, rosterBody, rosterRefusal } from './groupRoster.js'

const session = {
  venueId: 'v1',
  members: [
    { instanceId: 'm1', userId: 'u1', status: 'playing', memberState: 'paused' },
    { instanceId: 'm2', userId: 'u2', status: 'away' },
    { instanceId: 'm3', userId: 'u3', status: 'replaced' },
  ],
}

test('G-243: member status reads with its pause state', () => {
  assert.equal(memberStatusLabel(session.members[0]), 'Paused')
  assert.equal(memberStatusLabel(session.members[1]), 'Away, may rejoin')
  assert.equal(memberStatusLabel({ status: 'playing', memberState: 'spectating' }), 'Watching')
})

test('G-243: late joiners go on free machines; replacements on the group\'s own', () => {
  const machines = [{ instanceId: 'm1' }, { instanceId: 'm2' }, { instanceId: 'm3' }, { instanceId: 'm4' }]
  assert.deepEqual(lateJoinMachines(session, machines).map((m) => m.instanceId), ['m3', 'm4'])
  assert.deepEqual(replaceableMachines(session), ['m1', 'm2'])
})

test('G-243: the roster body, refusals in plain words', () => {
  assert.deepEqual(rosterBody(session, { action: 'replace', instanceId: 'm1', userId: 'u9' }).body,
    { venueId: 'v1', instanceId: 'm1', userId: 'u9', action: 'replace' })
  assert.equal(rosterBody(session, { action: 'late_join', instanceId: 'm4', userId: 'u2' }).error, 'That Player is already in this group')
  assert.equal(rosterBody(session, { action: 'late_join', instanceId: '', userId: 'u9' }).error, 'Choose the machine')
  assert.equal(rosterRefusal({ code: 'GROUP_FULL', error: 'x' }), 'The group is full for this title.')
  assert.equal(rosterRefusal({ error: 'Other' }), 'Other')
})
