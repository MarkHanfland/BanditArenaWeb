import test from 'node:test'
import assert from 'node:assert/strict'
import {
  eligibilityChip,
  filterTrainees,
  rosterStats,
  sessionStatusChip,
  traineeAction,
} from './cohortRoster.js'

test('training dashboard helpers map board stats and chips', () => {
  assert.deepEqual(rosterStats({
    stats: { totalTrainees: 12, checkedIn: 8, readyToStart: 6, eligibleReady: 7, actionNeeded: 2 },
  }), {
    totalTrainees: 12,
    checkedIn: 8,
    checkedInLabel: '8 / 12',
    readyToStart: 6,
    eligibleReady: 7,
    actionNeeded: 2,
  })
  assert.equal(eligibilityChip({ eligibility: 'eligible', checkedIn: true }).label, 'Checked In • Eligible')
  assert.equal(eligibilityChip({ eligibility: 'eligible', checkedIn: false }).label, 'Not Checked In • Eligible')
  assert.match(eligibilityChip({ eligibility: 'action_needed', eligibilityReason: 'Waiver Expired' }).label, /Action Needed/)
  assert.equal(sessionStatusChip({ sessionStatus: 'in_run', runElapsedSeconds: 1100 }).label, 'In Run • 18m 20s')
  assert.equal(sessionStatusChip({ sessionStatus: 'ready', gateOk: true }).label, 'Ready • Gate OK')
  assert.equal(sessionStatusChip({ sessionStatus: 'pending_restart' }).label, 'Pending Restart • Paused')
  assert.equal(traineeAction({ runActive: true, sessionStatus: 'in_run' }).kind, 'safety_stop')
  assert.equal(traineeAction({ eligibility: 'eligible', checkedIn: true, action: 'start_run' }).kind, 'start')
  assert.equal(traineeAction({ eligibility: 'eligible', checkedIn: false, action: 'check_in' }).kind, 'check_in')
})

test('training dashboard helpers filter trainees by cohort and media', () => {
  const rows = [
    { userId: 'a', optionId: 'c1:b1', cohortId: 'c1', mediaId: 'm1' },
    { userId: 'b', optionId: 'c1:b1', cohortId: 'c1', mediaId: 'm2' },
    { userId: 'c', optionId: 'c2:b2', cohortId: 'c2', mediaId: 'm1' },
  ]
  assert.equal(filterTrainees(rows, { cohortOptionId: 'c1:b1' }).length, 2)
  assert.equal(filterTrainees(rows, { mediaId: 'm1' }).length, 2)
  assert.equal(filterTrainees(rows, { cohortOptionId: 'c1:b1', mediaId: 'm1' }).length, 1)
})
