import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addDays,
  cellOpen,
  freeRunMinutes,
  isPassCode,
  machineHealth,
  needsReassign,
  nextOpenSlot,
  openCells,
  openGaps,
  openMarkers,
  walkInPlan,
  deskReadiness,
  formatNotReady,
  passFailureMessage,
  extendChoices,
  extendRoom,
  passPayload,
  partyLabels,
  paymentLabel,
  playerStatus,
  preTurnoverBands,
  reservationState,
  turnoverBuffers,
  waitingWalkIns,
  zoneAbbreviation,
} from './frontDesk.js'

// FR-SW-UI-018: the front desk sees each Player's status, and a walk-in goes to the next open time.

test('FR-SW-UI-018: a reservation shows booked, checked in, or no-show from its own status', () => {
  assert.equal(playerStatus({ slotId: 's1', status: 'booked' }), 'Booked')
  assert.equal(playerStatus({ slotId: 's1', status: 'checked_in' }), 'Checked in')
  assert.equal(playerStatus({ slotId: 's1', status: 'no_show' }), 'No-show')
  assert.equal(playerStatus({ slotId: 's1', status: 'available' }), '')
  assert.equal(playerStatus(undefined), '')
})

test('FR-SW-UI-018: playing and finished come from the session that carries the reservation', () => {
  const reservation = { slotId: 's1', status: 'checked_in' }
  assert.equal(playerStatus(reservation, [{ reservationId: 's1', status: 'active' }]), 'Playing')
  assert.equal(playerStatus(reservation, [{ reservationId: 's1', status: 'completed' }]), 'Finished')
  assert.equal(playerStatus(reservation, [{ reservationId: 'other', status: 'active' }]), 'Checked in', 'another reservation\'s session does not count')
  assert.equal(playerStatus(reservation, [{ reservationId: null, status: 'active' }]), 'Checked in', 'a session with no reservation is not matched')
  const live = {
    slotId: 's1',
    status: 'checked_in',
    startTime: '2099-09-07T11:00:00.000Z',
    endTime: '2099-09-07T11:30:00.000Z',
  }
  assert.equal(reservationState(live, [], {
    nowMs: Date.parse('2099-09-07T11:11:00.000Z'),
    machine: { link: { linkUp: true, treadmillState: 'OPERATING', sessionActive: true } },
  }).label, 'Playing')
})

const half = (iso) => ({ startTime: iso, endTime: new Date(Date.parse(iso) + 30 * 60000).toISOString() })
const columns = ['10:00', '10:30', '11:00', '11:30'].map((t) => half(`2099-09-07T${t}:00.000Z`))
const machines = [{ instanceId: 'm1', displayName: 'Bay 1' }, { instanceId: 'm2', displayName: 'Bay 2' }]
const at = (t) => Date.parse(`2099-09-07T${t}:00.000Z`)

test('FR-SW-UI-018: a walk-in goes on the first machine at the first half hour that has not started', () => {
  const slot = nextOpenSlot(columns, machines, [], at('10:10'))
  assert.equal(slot.machineId, 'm1')
  assert.equal(slot.startTime, '2099-09-07T10:30:00.000Z', 'the 10:00 half hour has started')
  assert.equal(slot.endTime, '2099-09-07T11:00:00.000Z')
  assert.equal(slot.machineName, 'Bay 1')
})

test('FR-SW-UI-018: a walk-in takes the second machine when the first is booked, and a later time when both are', () => {
  const book = (resourceId, t) => ({ resourceId, ...half(`2099-09-07T${t}:00.000Z`) })
  assert.equal(nextOpenSlot(columns, machines, [book('m1', '10:30')], at('10:10')).machineId, 'm2')
  const both = [book('m1', '10:30'), book('m2', '10:30')]
  assert.equal(nextOpenSlot(columns, machines, both, at('10:10')).startTime, '2099-09-07T11:00:00.000Z')
})

test('FR-SW-UI-018: a booking that spans two half hours holds both', () => {
  const long = { resourceId: 'm1', startTime: '2099-09-07T10:30:00.000Z', endTime: '2099-09-07T11:30:00.000Z' }
  const one = [machines[0]]
  assert.equal(nextOpenSlot(columns, one, [long], at('10:10')).startTime, '2099-09-07T11:30:00.000Z')
})

test('FR-SW-UI-018: no walk-in slot is offered when the day is over or full', () => {
  assert.equal(nextOpenSlot(columns, machines, [], at('12:00')), null)
  assert.equal(nextOpenSlot([], machines, [], at('10:00')), null)
  assert.equal(nextOpenSlot(columns, [], [], at('10:00')), null)
})

test('FR-SW-UI-018: a walk-in skips the turnover after a booking and a machine that is offline today', () => {
  const booked = [{ resourceId: 'm1', status: 'booked', ...half('2099-09-07T10:00:00.000Z') }]
  const one = [machines[0]]
  assert.equal(nextOpenSlot(columns, one, booked, at('09:50'), { turnoverMinutes: 15 }).startTime, '2099-09-07T11:00:00.000Z')
  const down = [{ ...machines[0], link: { linkUp: false, lastSeen: null } }, machines[1]]
  assert.equal(nextOpenSlot(columns, down, [], at('09:50'), { today: true }).machineId, 'm2')
  assert.equal(nextOpenSlot(columns, down, [], at('09:50')).machineId, 'm1', 'the live link only blocks today')
})

test('FR-SW-UI-018: a booking session shows playing or finished from the grid itself', () => {
  assert.equal(playerStatus({ slotId: 's1', status: 'checked_in', sessionStatus: 'active' }), 'Playing')
  assert.equal(playerStatus({ slotId: 's1', status: 'checked_in', sessionStatus: 'completed' }), 'Finished')
  assert.equal(reservationState({ status: 'booked' }).key, 'reserved')
  assert.equal(reservationState({ status: 'checked_in' }).key, 'active')
})

test('FR-SW-UI-018: payment reads paid, deposit paid, due, or how it is covered', () => {
  assert.equal(paymentLabel(null), '')
  assert.equal(paymentLabel({ status: 'recorded', gross: 30, collectedNow: 30 }), 'Paid')
  assert.equal(paymentLabel({ status: 'recorded', gross: 30, collectedNow: 10 }), 'Deposit paid')
  assert.equal(paymentLabel({ status: 'recorded', gross: 30, collectedNow: 0 }), 'Due at venue')
  assert.equal(paymentLabel({ status: 'credit', gross: 30 }), 'Membership')
  assert.equal(paymentLabel({ status: 'external', gross: 30 }), 'Pay at desk')
  assert.equal(paymentLabel({ status: 'card_on_file', gross: 30 }), 'Card on file')
  assert.equal(paymentLabel({ status: 'recorded', gross: 0 }), 'No charge')
})

test('FR-SW-UI-018: a block names its group, the seats it shares, and a walk-in', () => {
  const groups = [{ groupId: 'g1', name: 'Squad A' }]
  const seated = [
    { slotId: 'a', groupBookingId: 'gb1', status: 'booked' },
    { slotId: 'b', groupBookingId: 'gb1', status: 'booked' },
    { slotId: 'c', groupBookingId: 'gb1', status: 'no_show' },
  ]
  assert.deepEqual(partyLabels({ ...seated[0], playGroupId: 'g1' }, seated, groups), ['Squad A', '2-Player Group'])
  assert.deepEqual(partyLabels({ source: 'walk_in' }), ['Walk-in'])
  assert.deepEqual(partyLabels({ slotId: 'solo' }), [])
})

test('FR-SW-UI-018: each machine shows online, a warning, or offline from its link', () => {
  const now = at('10:00')
  assert.equal(machineHealth({ link: { linkUp: true } }, now).label, 'USER_STANDBY')
  assert.equal(machineHealth({ link: { linkUp: true, sessionActive: true } }, now).label, 'OPERATING')
  assert.equal(machineHealth({ link: { linkUp: true, treadmillState: 'OPERATING' } }, now).label, 'OPERATING')
  assert.equal(machineHealth({ link: { linkUp: true, safetyLatched: true } }, now).tone, 'warning')
  assert.equal(machineHealth({ link: { linkUp: true, treadmillState: 'SYSTEM_CALIBRATION' } }, now).label, 'Calibrating')
  assert.equal(machineHealth({ link: { linkUp: true, treadmillState: 'FAILURE' } }, now).offline, true)
  const blip = machineHealth({ link: { linkUp: false, lastSeen: new Date(now - 5 * 60000).toISOString() } }, now)
  assert.deepEqual([blip.tone, blip.offline, blip.note], ['warning', false, 'Remote stop unavailable.'])
  const gone = machineHealth({ link: { linkUp: false, lastSeen: new Date(now - 60 * 60000).toISOString() } }, now)
  assert.deepEqual([gone.tone, gone.offline], ['offline', true])
  assert.equal(machineHealth({ link: { linkUp: false, lastSeen: null } }, now).offline, true, 'a machine never heard from is offline')
  assert.equal(machineHealth({}, now).tone, 'unknown', 'no link report leaves the machine bookable')
  const servicing = { link: { linkUp: true }, blocks: [{ type: 'maintenance', reason: 'Belt swap', ...half('2099-09-07T09:45:00.000Z') }] }
  assert.deepEqual([machineHealth(servicing, now).label, machineHealth(servicing, now).note], ['Maintenance', 'Belt swap'])
})

test('FR-SW-UI-018: an open half hour keeps the turnover clear and stays off a block', () => {
  const machine = { instanceId: 'm1', blocks: [half('2099-09-07T11:30:00.000Z')] }
  const booked = [{ resourceId: 'm1', status: 'booked', ...half('2099-09-07T10:30:00.000Z') }]
  assert.equal(cellOpen(machine, columns[0], booked, 15), false, '10:00 would end inside the turnover before 10:30')
  assert.equal(cellOpen(machine, columns[0], booked, 0), true)
  assert.equal(cellOpen(machine, columns[2], booked, 15), false, '11:00 starts inside the turnover after 11:00')
  assert.equal(cellOpen(machine, columns[3], [], 0), false, 'the block holds 11:30')
  const noShow = [{ resourceId: 'm1', status: 'no_show', ...half('2099-09-07T10:30:00.000Z') }]
  assert.equal(cellOpen(machine, columns[1], noShow, 15), true, 'a no-show frees the machine')
})

test('FR-SW-UI-018: open cells skip started time and machines offline today, and a run is capped at two hours', () => {
  const down = { instanceId: 'm2', link: { linkUp: false } }
  const open = openCells(columns, [machines[0], down], [], 0, { nowMs: at('10:10'), today: true })
  assert.deepEqual([...open.get('m1')], [1, 2, 3])
  assert.deepEqual([...open.get('m2')], [])
  assert.equal(freeRunMinutes(open.get('m1'), 1), 90)
  assert.equal(freeRunMinutes(new Set([0, 1, 2, 3, 4, 5]), 0), 120)
  assert.equal(freeRunMinutes(open.get('m1'), 0), 0)
})

test('FR-SW-UI-018: the turnover after a booking is hatched, cut short by the next booking or closing', () => {
  const held = [
    { resourceId: 'm1', status: 'checked_in', ...half('2099-09-07T10:00:00.000Z') },
    { resourceId: 'm1', status: 'booked', startTime: '2099-09-07T10:40:00.000Z', endTime: '2099-09-07T11:30:00.000Z' },
    { resourceId: 'm1', status: 'no_show', ...half('2099-09-07T09:00:00.000Z') },
    { resourceId: 'm2', status: 'booked', ...half('2099-09-07T10:00:00.000Z') },
  ]
  const buffers = turnoverBuffers('m1', held, 15, '2099-09-07T11:40:00.000Z')
  assert.deepEqual(buffers.map((item) => [item.startTime.slice(11, 16), item.minutes]), [['10:30', 10], ['11:30', 10]])
  assert.deepEqual(turnoverBuffers('m1', held, 0, null), [])
  const before = preTurnoverBands('m1', held, 15, '2099-09-07T09:00:00.000Z')
  assert.ok(before.some((band) => band.side === 'pre' && band.endTime.startsWith('2099-09-07T10:00')))
  assert.equal(preTurnoverBands('m1', held, 0, null).length, 0)
})

test('the next booking starts when the single turnover window ends', () => {
  const machine = { instanceId: 'm1', blocks: [] }
  const held = [{ resourceId: 'm1', status: 'booked', startTime: '2099-09-07T11:00:00.000Z', endTime: '2099-09-07T11:30:00.000Z' }]
  const bounds = {
    openMs: Date.parse('2099-09-07T09:00:00.000Z'),
    closeMs: Date.parse('2099-09-07T21:00:00.000Z'),
    nowMs: Date.parse('2099-09-07T11:11:00.000Z'),
    today: true,
    minMinutes: 30,
  }
  const gaps = openGaps(machine, held, 5, bounds)
  assert.equal(gaps.length, 1)
  assert.equal(gaps[0].startTime, '2099-09-07T11:35:00.000Z')
  assert.ok(gaps[0].bookableMinutes >= 30)
  const morning = openGaps(machine, held, 5, { ...bounds, nowMs: Date.parse('2099-09-07T09:00:00.000Z') })
  assert.equal(morning[0].startTime, '2099-09-07T09:00:00.000Z')
  assert.equal(morning[1].startTime, '2099-09-07T11:35:00.000Z')
  const afternoon = openMarkers(gaps, 30, 30)
  assert.equal(afternoon[0], '2099-09-07T11:35:00.000Z')
  assert.ok(afternoon.includes('2099-09-07T12:30:00.000Z'))
  assert.ok(afternoon.includes('2099-09-07T17:00:00.000Z'))
})

test('a group walk-in takes the next start that has one bay per player', () => {
  const bounds = {
    openMs: Date.parse('2099-09-07T09:00:00.000Z'),
    closeMs: Date.parse('2099-09-07T21:00:00.000Z'),
    nowMs: Date.parse('2099-09-07T11:11:00.000Z'),
    today: true,
    minMinutes: 30,
  }
  const machines = [
    { instanceId: 'm1', displayName: 'Sim Machine 1', blocks: [] },
    { instanceId: 'm2', displayName: 'Sim Machine 2', blocks: [] },
  ]
  const held = [{ resourceId: 'm1', status: 'booked', startTime: '2099-09-07T11:00:00.000Z', endTime: '2099-09-07T11:30:00.000Z' }]
  const alone = walkInPlan(machines, held, 5, bounds, 1)
  assert.equal(alone.startTime, '2099-09-07T11:15:00.000Z')
  assert.equal(alone.machines[0].machineId, 'm2')
  const pair = walkInPlan(machines, held, 5, bounds, 2)
  assert.equal(pair.startTime, '2099-09-07T11:35:00.000Z')
  assert.deepEqual(pair.machines.map((item) => item.machineId), ['m1', 'm2'])
  assert.equal(walkInPlan(machines, held, 5, bounds, 3), null)
})

test('a checked-in booking is finished once its scheduled end passes', () => {
  const booking = {
    status: 'checked_in',
    sessionStatus: 'active',
    startTime: '2099-09-07T11:00:00.000Z',
    endTime: '2099-09-07T11:30:00.000Z',
  }
  const later = Date.parse('2099-09-07T12:32:00.000Z')
  assert.equal(reservationState(booking, [], { nowMs: later }).label, 'Finished')
  assert.equal(reservationState(booking, [], {
    nowMs: later,
    liveBooking: true,
    machine: { link: { treadmillState: 'OPERATING', sessionActive: true } },
  }).label, 'Finished')
  const gaps = openGaps(
    { instanceId: 'm1', blocks: [] },
    [{ resourceId: 'm1', status: 'checked_in', ...booking }],
    5,
    {
      openMs: Date.parse('2099-09-07T09:00:00.000Z'),
      closeMs: Date.parse('2099-09-07T21:00:00.000Z'),
      nowMs: later,
      today: true,
      minMinutes: 30,
    },
  )
  assert.equal(gaps[0].trackStart, '2099-09-07T11:35:00.000Z')
  assert.equal(gaps[0].startTime, '2099-09-07T12:35:00.000Z')
})

test('a walk-in that is still booked is waiting', () => {
  const now = at('10:00')
  const waiting = waitingWalkIns([
    { source: 'walk_in', status: 'booked', endTime: '2099-09-07T11:00:00.000Z' },
    { source: 'walk_in', status: 'checked_in', endTime: '2099-09-07T11:00:00.000Z' },
    { source: 'staff', status: 'booked', endTime: '2099-09-07T11:00:00.000Z' },
  ], now)
  assert.equal(waiting.length, 1)
})

test('FR-SW-UI-018: a coming booking on an offline or blocked machine must be moved', () => {
  const now = at('10:00')
  const later = { status: 'booked', ...half('2099-09-07T11:00:00.000Z') }
  const offline = { link: { linkUp: false } }
  assert.equal(needsReassign(later, offline, { nowMs: now, today: true }), true)
  assert.equal(needsReassign(later, offline, { nowMs: now, today: false }), false)
  assert.equal(needsReassign({ ...later, status: 'checked_in' }, offline, { nowMs: now, today: true }), false)
  assert.equal(needsReassign({ status: 'booked', ...half('2099-09-07T09:00:00.000Z') }, offline, { nowMs: now, today: true }), false)
  const blocked = { link: { linkUp: true }, blocks: [half('2099-09-07T11:15:00.000Z')] }
  assert.equal(needsReassign(later, blocked, { nowMs: now }), true)
})

test('FR-SW-UI-018: only a pass the camera reads or its code is sent for check-in', () => {
  const token = 'A'.repeat(40) + '_b-'
  assert.equal(isPassCode(`bandit-pass:${token}`), true)
  assert.equal(isPassCode(` ${token} `), true)
  assert.equal(isPassCode('not-a-real-pass'), false)
  assert.equal(isPassCode(''), false)
  assert.equal(passPayload(`  bandit-pass:${token}  `), `bandit-pass:${token}`)
  assert.equal(passFailureMessage('SESSION_PASS_EXPIRED'), 'Pass expired (60s limit) — ask player to refresh pass on phone.')
  assert.match(passFailureMessage('CHECK_IN_NOT_OPEN'), /opens on the day of the booking/)
  assert.match(passFailureMessage('SESSION_PASS_DEVICE', { machineName: 'Sim Machine 3' }), /Sim Machine 3/)
})

test('a new guest is not ready until height and the waiver are done', () => {
  const guest = { name: 'Alex M', dateOfBirth: '1990-01-01', safetyProfile: null }
  assert.match(deskReadiness(guest).label, /Waiver unsigned/)
  assert.match(deskReadiness(guest).label, /Height missing/)
  assert.equal(deskReadiness(guest).eligible, false)
  const ready = {
    dateOfBirth: '1990-01-01',
    waiverVersion: '1',
    safetyProfile: { heightCm: 178, weightKg: 72 },
  }
  assert.equal(deskReadiness(ready).eligible, true)
  assert.equal(formatNotReady('The current waiver must be signed'), 'Waiver unsigned')
  assert.match(formatNotReady('Profile is missing height, weight'), /Height missing/)
})

test('FR-SW-UI-018: day stepping and the zone name follow the calendar', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2026-03-01', -1), '2026-02-28')
  assert.equal(zoneAbbreviation('America/Chicago', '2026-12-01'), 'CST')
  assert.equal(zoneAbbreviation('America/Chicago', '2026-07-01'), 'CDT')
  assert.equal(zoneAbbreviation('', '2026-07-01'), '')
})

test('an Open marker never sits on top of the one before it', () => {
  const gaps = [{ startTime: '2026-11-19T16:55:00.000Z', bookableMinutes: 125 }]
  const at = (spacing) => openMarkers(gaps, 30, 30, spacing).map((iso) => iso.slice(11, 16))
  assert.deepEqual(at(0), ['16:55', '17:00', '17:30', '18:00', '18:30'])
  assert.deepEqual(at(20), ['16:55', '17:30', '18:00', '18:30'])
})

test('SVC-031: time can be added up to the next booking less its turnover, a block, or closing', () => {
  const at = (hhmm) => `2027-01-04T${hhmm}:00.000Z`
  const item = { slotId: 's1', resourceId: 'm1', endTime: at('10:30') }
  assert.equal(extendRoom(item, {}, [], 5, at('12:00')), 90)
  const next = { slotId: 's2', resourceId: 'm1', status: 'booked', startTime: at('11:00') }
  assert.equal(extendRoom(item, {}, [next], 5, at('12:00')), 25)
  assert.equal(extendRoom(item, {}, [{ ...next, status: 'cancelled' }, { ...next, resourceId: 'm2' }], 5, at('12:00')), 90)
  assert.equal(extendRoom(item, { blocks: [{ startTime: at('10:45'), endTime: at('11:30') }] }, [], 5, at('12:00')), 15)
  assert.deepEqual(extendChoices(90, 30), [15, 30, 60])
  assert.deepEqual(extendChoices(25, 30), [15])
  assert.deepEqual(extendChoices(10, 30), [])
})
