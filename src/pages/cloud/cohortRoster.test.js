import test from 'node:test'
import assert from 'node:assert/strict'
import {
  eligibilityChip,
  filterTrainees,
  statsOf,
  mediaLabel,
  traineeSubtitle,
  sessionStatusChip,
  traineeAction,
  seatPlan,
  blockSummary,
} from './cohortRoster.js'

test('training dashboard helpers map board stats and chips', () => {
  assert.deepEqual(statsOf([
    { checkedIn: true, sessionStatus: 'ready' },
    { checkedIn: true, sessionStatus: 'stopped' },
    { checkedIn: false, sessionStatus: 'blocked' },
    { checkedIn: true, sessionStatus: 'finished' },
  ]), { totalTrainees: 4, checkedIn: 3, readyToStart: 1, actionNeeded: 2 })
  assert.equal(statsOf([]).totalTrainees, 0)
  assert.equal(eligibilityChip({ eligibility: 'eligible', checkedIn: true }).label, 'Checked In • Eligible')
  assert.equal(eligibilityChip({ eligibility: 'eligible', checkedIn: false }).label, 'Not Checked In • Eligible')
  assert.match(eligibilityChip({ eligibility: 'action_needed', eligibilityReason: 'Waiver Expired' }).label, /Action Needed/)
  assert.equal(traineeSubtitle({ timeLabel: '09:00 - 09:30', scenario: 'Cargo Run' }), '09:00 - 09:30 • Cargo Run')
  assert.equal(mediaLabel({ title: 'Cargo Run', stagedMachines: 3, classMachines: 4, stagedAcrossFleet: false }), 'Cargo Run (ready on 3 of 4 machines)')
})

test('UI-018: a trainee row shows what the machine is doing, and only the action that fits', () => {
  const rows = {
    in_run: ['In Run • 18m 20s', 'safety_stop', 'safety_stop'],
    stopped: ['Safety Stop', 'safety_start', 'safety_start'],
    paused: ['Paused • 18m 20s', 'resume_run', 'resume'],
    link_down: ['Machine not connected', null, undefined],
    finished: ['Finished', null, undefined],
    no_show: ['No-Show', null, undefined],
    ready: ['Ready to Start', 'start_run', 'start'],
  }
  for (const [sessionStatus, [label, action, kind]] of Object.entries(rows)) {
    const trainee = { sessionStatus, action, runElapsedSeconds: 1100, eligibility: 'eligible', checkedIn: false }
    assert.equal(sessionStatusChip(trainee).label, label)
    assert.equal(traineeAction(trainee)?.kind, kind)
  }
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

test('SVC-035: a class gives each trainee a machine, and says why when it cannot', () => {
  const machines = [{ instanceId: 'm1' }, { instanceId: 'm2' }, { instanceId: 'old', status: 'decommissioned' }]
  const when = { date: '2027-01-04', time: '09:00', minutes: 30, weeks: 2 }
  const plan = seatPlan([{ userId: 'a' }, { userId: 'b' }], machines, { ...when, mediaId: 'trail' })
  assert.equal(plan.ready, true)
  assert.deepEqual(plan.seats, [{ userId: 'a', resourceId: 'm1', mediaId: 'trail' }, { userId: 'b', resourceId: 'm2', mediaId: 'trail' }])
  const full = seatPlan([{ userId: 'a' }, { userId: 'b' }, { userId: 'c' }], machines, when)
  assert.equal(full.ready, false)
  assert.match(full.note, /2 machines for 3 trainees/)
  assert.equal(seatPlan([{ userId: 'a' }], machines, { ...when, minutes: 0 }).ready, false)
  assert.equal(seatPlan([{ userId: 'a' }], machines, { ...when, date: '' }).ready, false)
})

test('SVC-035: a class booking names the times that were not free', () => {
  const name = (id) => ({ a: 'Ann' })[id] || 'A trainee'
  const failed = [{ userId: 'a', startTime: '2027-01-11T15:00:00.000Z', error: 'The machine is taken.' }]
  assert.deepEqual(blockSummary({ data: { booked: [{}, {}] } }, name), { severity: 'success', text: 'Booked 2 seats.' })
  const some = blockSummary({ data: { booked: [{}], failed } }, name)
  assert.equal(some.severity, 'warning')
  assert.match(some.text, /Ann on 2027-01-11: The machine is taken\./)
  assert.equal(blockSummary({ error: 'x', details: { failed } }, name).severity, 'error')
  assert.equal(blockSummary({ error: 'Not your cohort' }, name).text, 'Not your cohort')
})
