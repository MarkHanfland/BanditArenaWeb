import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canTakeParty,
  gateStatusOf,
  machineTileStyle,
  canOneTapDispatch,
  fleetTileStyle,
  formatCycleClock,
  formatTurnoverSeconds,
  formatUpdatedAgo,
  formatWait,
  assignedBayList,
  bayLabel,
  boardingClockLabel,
  compareMachines,
  fleetHero,
  groupTag,
  hexToRgba,
  partyActionLabel,
  partyContext,
  idleGateChecklist,
  safetyGateRows,
  showDeckAvatar,
  showSafetyGate,
  waitingPositionLabel,
  machineCounts,
  queueRowActions,
  readySubtitle,
  waitCallLabel,
  waitlistAction,
} from './liveQueue.js'

test('live queue helpers format wait, turnover, and fleet tiles', () => {
  assert.equal(formatWait(16), '16 min')
  assert.equal(formatTurnoverSeconds(45), '45s')
  assert.equal(formatCycleClock(228, 480), '4:12 / 8:00')
  assert.equal(fleetTileStyle('ready').detail, 'Ready')
  assert.equal(fleetTileStyle('ready').bg, '#161B22')
  assert.equal(fleetTileStyle('ready').border, '#263042')
  assert.equal(fleetTileStyle('ready').pillColor, '#6ee7b7')
  assert.equal(fleetTileStyle('in_cycle').border, '#43a047')
  assert.equal(readySubtitle({ in_cycle: 18, unloading: 2, closed: 1 }), '18 In Cycle · 2 Unloading · 1 Closed')
  assert.match(formatUpdatedAgo(Date.now() - 2000, Date.now()), /Updated 2s ago/)
})

test('live queue helpers map waitlist and group actions', () => {
  assert.equal(canOneTapDispatch({ dispatchState: 'loading', gate: { sensedOk: true } }), true)
  assert.equal(canOneTapDispatch({ dispatchState: 'ready' }), false)
  assert.equal(groupTag({ partySize: 4 }, 0).code, 'GP_01')
  assert.match(waitCallLabel({ calledAt: '2026-12-01T00:00:00Z', partySize: 4, gateOkCount: 4 }), /Boarding/)
  assert.equal(waitCallLabel({ estimatedWaitMinutes: 12 }), 'Waiting · ~12 min')
  const called = queueRowActions({ partySize: 4, calledAt: 'x', gateOkCount: 4 }, 4)
  assert.equal(called.find((action) => action.id === 'dispatch-group')?.disabled, false)
  assert.equal(called.find((action) => action.id === 'dispatch-group')?.label, 'Dispatch Group (4)')
  assert.equal(called.some((action) => action.id === 'drop-rider'), false)
  const waitingGate = queueRowActions({ partySize: 4, calledAt: 'x', gateOkCount: 2 }, 1)
  assert.equal(waitingGate.find((action) => action.id === 'dispatch-group')?.disabled, true)
  const short = queueRowActions({ partySize: 4, calledAt: 'x', gateOkCount: 2, colorName: 'Orange' }, 3)
  assert.equal(short.some((action) => action.id === 'drop-rider'), false)
  assert.equal(short.find((action) => action.id === 'dispatch-group')?.label, 'Dispatch Orange Group (4)')
  assert.equal(short.find((action) => action.id === 'dispatch-group')?.disabled, true)
  const fits = queueRowActions({ partySize: 2 }, 3)
  assert.equal(fits.find((action) => action.id === 'edit-group').variant, 'outlined')
  assert.equal(fits.find((action) => action.id === 'call-group')?.label, 'Call Group (2)')
  const blocked = queueRowActions({ partySize: 4 }, 3)
  assert.equal(blocked.some((action) => action.id === 'edit-group'), true)
  assert.equal(blocked.find((action) => action.id === 'call-group')?.disabled, true)
  assert.equal(blocked.find((action) => action.id === 'call-group')?.reason, 'Waiting for 4 ready machines')
  assert.equal(blocked.find((action) => action.id === 'edit-group')?.secondary, true)
  assert.equal(waitlistAction({ partySize: 2 }, 3).kind, 'call-group')
  assert.equal(bayLabel({ displayName: 'Sim Machine 2' }), 'Machine 02')
  assert.equal(fleetHero({ dispatchState: 'ready' }, 480).primary, 'Gate checked at start')
  assert.equal(fleetHero({ dispatchState: 'ready', gate: { status: 'ok' } }, 480).primary, 'Gate OK')
  assert.equal(fleetHero({ dispatchState: 'ready' }, 480).progress, null)
  assert.equal(fleetHero({ dispatchState: 'in_cycle', cycleSecondsLeft: 375 }, 480).primary, '6:15')
  assert.equal(partyActionLabel({ partySize: 3, colorName: 'Gold' }, 'Call'), 'Call Gold Group (3)')
  assert.equal(waitingPositionLabel({ estimatedWaitMinutes: 6 }, 3), '#3 in line · ~6 min')
  assert.equal(waitingPositionLabel({ estimatedWaitMinutes: 1 }, 1, true), '#1 in line · Ready to call')
  assert.equal(boardingClockLabel({ boardingSecondsLeft: 42, partySize: 4, gateOkCount: 4 }).clock, '0:42 left')
  assert.equal(boardingClockLabel({ boardingSecondsLeft: -15, partySize: 4, gateOkCount: 0 }).clock, 'Boarding overdue · +0:15')
  assert.equal(bayLabel({ displayName: 'Sim Machine 2 - Pro' }), 'Machine 02')
  assert.equal(boardingClockLabel({ boardingSecondsLeft: 42, partySize: 4, gateOkCount: 4 }).gates, '4 of 4 ready to dispatch')
  assert.equal(assignedBayList(
    { assignedInstanceIds: ['a', 'b'] },
    [{ instanceId: 'a', displayName: 'Sim Machine 4' }, { instanceId: 'b', displayName: 'Sim Machine 7' }],
  ), 'Machines 04, 07')
  assert.equal(hexToRgba('#f57c00', 0.14), 'rgba(245, 124, 0, 0.14)')
  assert.deepEqual(
    ['Sim Machine 10', 'Sim Machine 2', 'Sim Machine 1'].map((displayName) => ({ displayName })).sort(compareMachines).map((machine) => machine.displayName),
    ['Sim Machine 1', 'Sim Machine 2', 'Sim Machine 10'],
  )
  const fleet = [
    { instanceId: 'm3', displayName: 'Sim Machine 3 - Core', dispatchState: 'in_cycle', groupDispatchId: 'gd-1', assignedEntryId: 'e1', queueCode: 'GP-06', colorName: 'Pink', color: '#ec407a' },
    { instanceId: 'm4', displayName: 'Sim Machine 4 - Core', dispatchState: 'in_cycle', groupDispatchId: 'gd-1', assignedEntryId: 'e1', queueCode: 'GP-06', colorName: 'Pink', color: '#ec407a' },
    { instanceId: 'm5', displayName: 'Sim Machine 5 - Pro', dispatchState: 'in_cycle', groupDispatchId: 'gd-1', assignedEntryId: 'e1', queueCode: 'GP-06', colorName: 'Pink', color: '#ec407a' },
  ]
  const party = partyContext(fleet[1], fleet, [])
  assert.equal(party.badge, 'GP-06 · Pink Group (Machine 2 of 3)')
  assert.equal(party.strip, 'GP-06 · Pink Group · Party of 3')
  assert.deepEqual(party.siblings.map((bay) => bay.label), [
    'Sim Machine 3 - Core · In Cycle',
    'Sim Machine 4 - Core · Current',
    'Sim Machine 5 - Pro · In Cycle',
  ])
  const loading = {
    dispatchState: 'loading',
    assignedEntryId: 'e1',
    gate: { heightCheck: 'fail', boundaryCheck: 'ok', safetyLatch: 'ok', sensedOk: false },
  }
  assert.equal(showDeckAvatar({ userStatus: 4, dispatchState: 'ready' }), false)
  assert.equal(showDeckAvatar({ userStatus: 0, dispatchState: 'ready' }), false)
  assert.equal(showDeckAvatar({ userStatus: 3, dispatchState: 'loading' }), true)
  const idle = idleGateChecklist(
    { dispatchState: 'ready', gate: { safetyLatch: 'ok', boundaryCheck: 'ok', sensedOk: true } },
    { treadmillState: 'USER_STANDBY', linkUp: true, trackingConfidence: 0.94, trackingFresh: true },
  )
  assert.deepEqual(idle.map((row) => row.label), [
    'Startup Complete',
    'Safety Latch Clear',
    'Tracking Confidence',
    'Rider Boundary Clear',
  ])
  assert.equal(idle.every((row) => row.ok), true)
  // Nothing reported is not a pass.
  assert.deepEqual(idleGateChecklist({}, {}).map((row) => row.ok), [null, null, null, null])
  assert.equal(idleGateChecklist({}, { linkUp: true, treadmillState: 'SAFETY_STOP' })[1].ok, false)
  assert.equal(showSafetyGate(loading), true)
  assert.equal(showSafetyGate({ dispatchState: 'in_cycle' }), false)
  const rows = safetyGateRows(loading, { trackingConfidence: 0.2, trackingFresh: true, lowConfidenceThreshold: 0.33 })
  assert.equal(rows.find((row) => row.id === 'height').detail, 'Outside model')
  assert.equal(rows.find((row) => row.id === 'boundary').ok, true)
  assert.equal(rows.find((row) => row.id === 'tracking').detail, '0.20 too low')
  assert.deepEqual(machineCounts([
    { dispatchState: 'ready' },
    { dispatchState: 'in_cycle' },
    { dispatchState: 'unloading' },
    { dispatchState: 'closed' },
  ]), { ready: 1, in_cycle: 1, unloading: 1, closed: 1, loading: 0, unavailable: 0 })
})

test('SVC-045: a stopped or disconnected machine is never ready', () => {
  const stopped = { instanceId: 'a', dispatchState: 'ready', safetyLatched: true, linkUp: true }
  const offline = { instanceId: 'b', dispatchState: 'ready', linkUp: false }
  const ready = { instanceId: 'c', dispatchState: 'ready', linkUp: true, available: true, gate: { status: 'unknown' } }
  assert.deepEqual([stopped, offline, ready].map(gateStatusOf), ['stopped', 'offline', 'unknown'])
  assert.deepEqual([stopped, offline, ready].map(canTakeParty), [false, false, true])
  assert.equal(machineTileStyle(stopped).label, 'Safety Stop')
  assert.equal(machineTileStyle(offline).label, 'Not Connected')
  const counts = machineCounts([stopped, offline, ready])
  assert.equal(counts.ready, 1)
  assert.match(readySubtitle(counts), /2 stopped or not connected/)
  assert.match(fleetHero({ ...offline, dispatchState: 'in_cycle' }, 240).primary, /Go to the machine/)
})

test('SVC-045: a ride says when the machine has not started it', () => {
  const machine = { dispatchState: 'in_cycle', linkUp: true, cycleSecondsLeft: 60 }
  assert.match(fleetHero({ ...machine, startStatus: 'waiting' }, 240).caption, /waiting for the machine to start/)
  assert.match(fleetHero({ ...machine, startStatus: 'no_answer' }, 240).primary, /has not answered/)
  assert.equal(fleetHero({ ...machine, startStatus: 'started' }, 240).caption, 'remaining')
  assert.equal(fleetHero({ dispatchState: 'loading', linkUp: true, startError: 'Deck not clear' }, 240).primary, 'Did not start: Deck not clear')
})
