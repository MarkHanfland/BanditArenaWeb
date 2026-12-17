import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildVenueBoard,
  canStartSession,
  gateStatus,
  readyStatus,
  cardPresentation,
  checkInLabel,
  commandLabel,
  healthLabel,
  homeMachineStatus,
  hoursLine,
  machineLiveStatus,
  machineReportsIdle,
  serviceActions,
  serviceLabel,
  stopNeedsConfirm,
  venueCalendarDate,
} from './venueDashboard.js'

const now = new Date('2026-11-19T20:15:00.000Z')

test('the board puts the machine that is playing first and names the player', () => {
  const board = buildVenueBoard({
    now,
    timeZone: 'America/Chicago',
    machines: [
      { instanceId: 'bay-2', displayName: 'Bay 2', healthState: 'healthy' },
      { instanceId: 'bay-1', displayName: 'Bay 1', healthState: 'stale', lastSeen: '2026-11-19T18:00:00.000Z' },
    ],
    users: [{ userId: 'player-1', name: 'Alex Runner' }, { userId: 'player-2', name: 'Jordan Hale' }],
    sessions: [{ instanceId: 'bay-1', status: 'active', userId: 'player-1', venueId: 'venue-1' }],
    reservations: [
      {
        slotId: 'slot-1',
        resourceId: 'bay-1',
        userId: 'player-1',
        status: 'checked_in',
        startTime: '2026-11-19T20:00:00.000Z',
        endTime: '2026-11-19T20:30:00.000Z',
      },
      {
        slotId: 'slot-2',
        resourceId: 'bay-2',
        userId: 'player-2',
        status: 'booked',
        startTime: '2026-11-19T21:00:00.000Z',
        endTime: '2026-11-19T21:30:00.000Z',
      },
    ],
    incidents: [],
  })
  assert.equal(board.machineCount, 2)
  assert.equal(board.playing, 1)
  assert.equal(board.onTheBook, 2)
  assert.equal(board.attention, 1)
  assert.equal(board.cards[0].displayName, 'Bay 1')
  assert.equal(board.cards[0].activity, 'playing')
  assert.match(board.cards[0].headline, /Alex Runner is playing until/)
  assert.equal(board.cards[1].activity, 'upcoming')
  assert.match(board.cards[1].headline, /Jordan Hale is next at/)
  assert.equal(board.cards[1].needsAttention, false)
  const numbered = buildVenueBoard({
    now,
    timeZone: 'America/Chicago',
    machines: [
      { instanceId: 'm10', displayName: 'Sim Machine 10', healthState: 'healthy', linkUp: true, lastSeen: now.toISOString(), treadmillState: 'OPERATING', sessionActive: true },
      { instanceId: 'm2', displayName: 'Sim Machine 2', healthState: 'healthy', linkUp: true, lastSeen: now.toISOString(), treadmillState: 'USER_STANDBY' },
    ],
    users: [],
    sessions: [{ instanceId: 'm10', status: 'active', userId: 'player-1' }],
    reservations: [],
  })
  assert.deepEqual(numbered.cards.map((card) => card.displayName), ['Sim Machine 2', 'Sim Machine 10'])
  assert.equal(board.cards[0].playerName, 'Alex Runner')
  assert.equal(board.cards[0].checkInLabel, 'Checked in')
  assert.equal(board.summary.sessions.inSession, 1)
  assert.equal(checkInLabel('booked'), 'Booked, not checked in')
  const ready = {
    checkInStatus: 'checked_in',
    playerUserId: 'player-2',
  }
  assert.equal(canStartSession(ready, { key: 'standby' }), true)
  assert.equal(canStartSession(ready, { key: 'offline' }), false)
  assert.equal(canStartSession({ checkInStatus: 'booked', playerUserId: 'player-2' }, { key: 'standby' }), false)
})

test('a venue-local date follows the venue clock, not UTC', () => {
  assert.equal(venueCalendarDate(now, 'America/Chicago'), '2026-11-19')
  assert.equal(venueCalendarDate(new Date('2026-11-20T04:30:00.000Z'), 'America/Chicago'), '2026-11-19')
})

test('hours say when the venue is closed', () => {
  assert.equal(hoursLine({ closed: 'holiday' }), 'Closed today for a holiday')
  assert.equal(hoursLine({ closed: 'hours' }), 'Closed today')
})

test('an idle machine reports health: unhealthy needs attention and session services are not stopped', () => {
  assert.equal(healthLabel('unhealthy'), 'A safety-critical service has failed')
  const board = buildVenueBoard({
    now,
    timeZone: 'America/Chicago',
    machines: [{ instanceId: 'bay-1', displayName: 'Bay 1', healthState: 'unhealthy', lastSeen: '2026-11-19T20:14:50.000Z' }],
    users: [],
    sessions: [],
    reservations: [],
  })
  assert.equal(board.attention, 1)
  assert.equal(serviceLabel({ serviceName: 'CameraSimulator', running: false, failed: false, lifecycle: 'session' }), 'starts with a session')
  assert.equal(serviceLabel({ serviceName: 'UserController', running: false, failed: true, lifecycle: 'core' }), 'failed')
  assert.equal(serviceLabel({ serviceName: 'TreadmillController', running: true, failed: false, lifecycle: 'core' }), 'running')
  assert.equal(serviceLabel({ serviceName: 'Legacy', running: false }), 'stopped')
})

test('service rows offer only the actions that make sense, and a safety-critical stop is confirmed', () => {
  assert.deepEqual(serviceActions({ running: true, lifecycle: 'core' }), ['service-restart', 'service-stop'])
  assert.deepEqual(serviceActions({ running: false, lifecycle: 'core' }), ['service-start'])
  assert.deepEqual(serviceActions({ running: false, failed: false, lifecycle: 'session' }), [])
  assert.deepEqual(serviceActions({ running: false, failed: true, lifecycle: 'session' }), ['service-start'])
  assert.equal(stopNeedsConfirm({ serviceName: 'SafetyController', safetyCritical: true }), true)
  assert.equal(stopNeedsConfirm({ serviceName: 'UserController', safetyCritical: false }), false)
})

test('a remote command says whether the machine applied it, refused it, or never picked it up', () => {
  assert.deepEqual(commandLabel({ type: 'service-restart', serviceName: 'UserController', status: 'queued' }), {
    text: 'Restart UserController · waiting for the machine',
    color: 'info',
  })
  assert.equal(commandLabel({ type: 'safety-stop', status: 'applied' }).text, 'Safety stop · applied')
  assert.deepEqual(commandLabel({
    type: 'config-patch',
    status: 'refused',
    detail: 'Configuration updates are blocked while the treadmill is operating',
  }), {
    text: 'Configuration change · refused: Configuration updates are blocked while the treadmill is operating',
    color: 'error',
  })
  assert.equal(commandLabel({ type: 'safety-start', status: 'expired' }).color, 'warning')
})

test('UI-018 booking venue machine status distinguishes operating, standby, safety stop, link down, and offline', () => {
  const stamp = now.toISOString()
  assert.equal(machineLiveStatus({}, { linkUp: true, treadmillState: 'USER_STANDBY', lastSeen: stamp }, now).label, 'USER_STANDBY')
  assert.equal(machineLiveStatus({}, { linkUp: true, sessionActive: true, treadmillState: 'OPERATING', lastSeen: stamp }, now).key, 'operating')
  assert.equal(machineLiveStatus({}, { linkUp: true, sessionActive: false, treadmillState: 'OPERATING', lastSeen: stamp }, now).key, 'operating')
  assert.equal(machineLiveStatus({}, { linkUp: true, playerSession: { active: false }, sessionActive: true, treadmillState: 'OPERATING', lastSeen: stamp }, now).key, 'operating')
  assert.equal(machineLiveStatus({}, { linkUp: true, playerSession: { active: true, displayName: 'Alex' }, treadmillState: 'USER_STANDBY', lastSeen: stamp }, now).key, 'operating')
  assert.equal(machineLiveStatus({}, {
    linkUp: true,
    sessionActive: true,
    treadmillState: 'OPERATING',
    lastSeen: stamp,
    services: [{ serviceName: 'CameraSimulator', lifecycle: 'session', running: false, hasHeartbeat: false }],
  }, now).key, 'operating')
  assert.equal(machineLiveStatus({}, { safetyLatched: true, treadmillState: 'SAFETY_STOP', lastSeen: stamp }, now).key, 'safety_stop')
  assert.equal(machineLiveStatus({}, {
    linkUp: false,
    lastSeen: new Date(now.getTime() - 45_000).toISOString(),
  }, now).key, 'link_down')
  assert.equal(machineLiveStatus({}, {
    linkUp: false,
    lastSeen: new Date(now.getTime() - 20 * 60_000).toISOString(),
  }, now).key, 'offline')
  assert.equal(machineLiveStatus({ status: 'pending_registration', registrationPending: true }, {}, now).label, 'Pending registration')
})

test('home status does not report standby or allow a launch while the link is down or unknown', () => {
  const stamp = now.toISOString()
  assert.equal(homeMachineStatus({}, null).key, 'offline')
  assert.equal(homeMachineStatus({}, {}).key, 'offline')
  assert.equal(homeMachineStatus({}, { treadmillState: 'USER_STANDBY' }).key, 'offline')
  assert.equal(homeMachineStatus({}, {
    linkUp: false,
    treadmillState: 'USER_STANDBY',
    lastSeen: new Date(now.getTime() - 20 * 60_000).toISOString(),
  }).key, 'offline')
  assert.equal(homeMachineStatus({}, {
    linkUp: true,
    treadmillState: 'USER_STANDBY',
    lastSeen: stamp,
  }).key, 'standby')
})

test('UI-018 booking venue board summary covers fleet, bookings, groups, and alerts', () => {
  const board = buildVenueBoard({
    now,
    timeZone: 'America/Chicago',
    machines: [
      {
        instanceId: 'bay-1',
        displayName: 'Bay-01',
        healthState: 'healthy',
        linkUp: true,
        sessionActive: true,
        treadmillState: 'OPERATING',
        lastSeen: now.toISOString(),
      },
      {
        instanceId: 'bay-2',
        displayName: 'Bay-02',
        healthState: 'healthy',
        linkUp: true,
        treadmillState: 'USER_STANDBY',
        lastSeen: now.toISOString(),
      },
    ],
    users: [{ userId: 'player-1', name: 'Alex' }],
    sessions: [
      { instanceId: 'bay-1', status: 'active', userId: 'player-1', groupBookingId: 'group-run-1' },
    ],
    reservations: [
      {
        slotId: 'slot-1',
        resourceId: 'bay-1',
        userId: 'player-1',
        status: 'checked_in',
        startTime: '2026-11-19T20:00:00.000Z',
        endTime: '2026-11-19T20:30:00.000Z',
        groupBookingId: 'group-run-1',
      },
      {
        slotId: 'slot-2',
        resourceId: 'bay-2',
        userId: 'player-1',
        status: 'booked',
        source: 'walk_in',
        startTime: '2026-11-19T21:00:00.000Z',
        endTime: '2026-11-19T21:30:00.000Z',
        staffFlag: 'title_disabled',
      },
    ],
    playGroups: [
      // Roster "active" must not count as an in-progress run.
      { groupId: 'roster-only', status: 'active' },
    ],
    incidents: [{}],
  })
  assert.equal(board.summary.fleet.online, 2)
  assert.equal(board.summary.fleet.operating, 1)
  assert.equal(board.summary.bookings.total, 2)
  assert.equal(board.summary.bookings.checkedIn, 1)
  assert.equal(board.summary.bookings.walkIns, 1)
  assert.equal(board.summary.groups.inProgress, 1)
  assert.equal(board.summary.groups.confirmed, 0)
  assert.equal(board.summary.alerts.flaggedBookings, 1)
  assert.ok(board.summary.alerts.actionNeeded >= 1)
})

test('UI-018 Active Groups ignores idle play-group rosters when no machine is running', () => {
  const board = buildVenueBoard({
    now,
    timeZone: 'America/Chicago',
    machines: [{
      instanceId: 'bay-1',
      displayName: 'L5 A2 Tread 1',
      healthState: 'stale',
      linkUp: false,
      lastSeen: null,
    }],
    users: [{ userId: 'player-1', name: 'Alex' }],
    // Stale cloud session on an offline machine must not count as in progress.
    sessions: [{ instanceId: 'bay-1', status: 'active', userId: 'player-1', groupBookingId: 'stale-group' }],
    reservations: [],
    playGroups: [{ groupId: 'roster-1', status: 'active' }],
    incidents: [],
  })
  assert.equal(board.summary.fleet.online, 0)
  assert.equal(board.summary.groups.inProgress, 0)
  assert.equal(board.summary.groups.confirmed, 0)
})

test('booking venue cards sort numerically and a checked-in player inside the load window is turnover', () => {
  const board = buildVenueBoard({
    now,
    timeZone: 'America/Chicago',
    turnoverTargetSeconds: 300,
    machines: [
      { instanceId: 'm2', displayName: 'Sim Machine 2', linkUp: true, treadmillState: 'USER_STANDBY', lastSeen: now.toISOString() },
    ],
    users: [{ userId: 'player-2', name: 'Alex M.' }],
    sessions: [],
    reservations: [{
      slotId: 'soon',
      resourceId: 'm2',
      userId: 'player-2',
      status: 'checked_in',
      startTime: '2026-11-19T20:20:00.000Z',
      endTime: '2026-11-19T20:50:00.000Z',
    }],
  })
  assert.equal(board.cards[0].turnover.phase, 'loading')
  assert.equal(board.cards[0].turnover.targetSec, 300)
  assert.equal(board.summary.turnover.targetSeconds, 300)
  assert.equal(board.arrivals.length, 1)
  assert.equal(board.arrivals[0].name, 'Alex M.')
  assert.equal(board.arrivals[0].eligibilityLabel, 'Eligible')
})

test('an operating group counts as in progress and leaves the arrivals strip', () => {
  const machines = [1, 2, 3, 4].map((n) => ({
    instanceId: `m${n}`,
    displayName: `Sim Machine ${n}`,
    linkUp: true,
    treadmillState: 'OPERATING',
    sessionActive: true,
    lastSeen: now.toISOString(),
  }))
  const board = buildVenueBoard({
    now,
    timeZone: 'America/Chicago',
    turnoverTargetSeconds: 300,
    machines,
    users: [1, 2, 3, 4].map((n) => ({ userId: `p${n}`, name: `Sim Player ${n}` })),
    sessions: [],
    playGroups: [{ groupId: 'alpha', name: 'Alpha Group' }],
    reservations: [1, 2, 3, 4].map((n) => ({
      slotId: `slot-${n}`,
      resourceId: `m${n}`,
      userId: `p${n}`,
      status: 'checked_in',
      playGroupId: 'alpha',
      groupBookingId: 'alpha-booking',
      startTime: '2026-11-19T20:00:00.000Z',
      endTime: '2026-11-19T20:30:00.000Z',
    })),
  })
  assert.equal(board.summary.sessions.inSession, 4)
  assert.equal(board.summary.groups.inProgress, 1)
  assert.equal(board.summary.groups.readiness, 'Alpha Group · 4/4 Playing')
  assert.equal(board.arrivals.length, 0)
  assert.equal(board.summary.turnover.averageSeconds, null)
  assert.equal(board.cards[0].groupName, 'Alpha Group')
  assert.equal(board.cards[0].playerName, 'Sim Player 1')
})

test('an active session leaves arrivals and keeps the reservation clock', () => {
  const playingNow = new Date('2026-11-19T20:10:00.000Z')
  const board = buildVenueBoard({
    now: playingNow,
    timeZone: 'America/Chicago',
    turnoverTargetSeconds: 300,
    machines: [{
      instanceId: 'm1',
      displayName: 'Sim Machine 1',
      linkUp: true,
      treadmillState: 'USER_STANDBY',
      sessionActive: false,
      lastSeen: playingNow.toISOString(),
    }],
    users: [{ userId: 'p1', name: 'Sim Player 1' }],
    sessions: [{ instanceId: 'm1', status: 'active', reservationId: 'slot-1', userId: 'p1', venueId: 'venue-1' }],
    playGroups: [{ groupId: 'alpha', name: 'Alpha Group' }],
    reservations: [{
      slotId: 'slot-1',
      resourceId: 'm1',
      userId: 'p1',
      status: 'checked_in',
      playGroupId: 'alpha',
      groupBookingId: 'alpha-booking',
      startTime: '2026-11-19T20:00:00.000Z',
      endTime: '2026-11-19T20:30:00.000Z',
      titleName: 'Alpine Trail Run',
    }],
  })
  assert.equal(board.arrivals.length, 0)
  assert.equal(board.cards[0].reservationEnd, '2026-11-19T20:30:00.000Z')
  assert.equal(board.cards[0].mediaName, 'Alpine Trail Run')
  assert.equal(board.cards[0].liveStatus.key, 'operating')
  assert.equal(board.summary.groups.readiness, 'Alpha Group · 1/1 Playing')
})

test('an operating bay keeps the group after the reservation window', () => {
  const later = new Date('2026-11-19T20:35:00.000Z')
  const board = buildVenueBoard({
    now: later,
    timeZone: 'America/Chicago',
    machines: [{
      instanceId: 'm1',
      displayName: 'Sim Machine 1',
      productId: 'core',
      linkUp: true,
      treadmillState: 'OPERATING',
      sessionActive: true,
      lastSeen: later.toISOString(),
    }],
    users: [{ userId: 'p1', name: 'Sim Player 1' }],
    sessions: [],
    playGroups: [{ groupId: 'alpha', name: 'Alpha Group' }],
    reservations: [{
      slotId: 'slot-1',
      resourceId: 'm1',
      userId: 'p1',
      status: 'checked_in',
      playGroupId: 'alpha',
      groupBookingId: 'alpha-booking',
      startTime: '2026-11-19T20:00:00.000Z',
      endTime: '2026-11-19T20:30:00.000Z',
      titleName: 'Alpine Trail Run',
    }],
  })
  assert.equal(board.cards[0].groupName, 'Alpha Group')
  assert.equal(board.cards[0].playerName, 'Sim Player 1')
  assert.equal(board.cards[0].mediaName, 'Alpine Trail Run')
  assert.equal(board.cards[0].reservationTime.includes('–'), true)
  assert.equal(board.summary.groups.inProgress, 1)
  assert.equal(board.summary.groups.readiness, 'Alpha Group · 1/1 Playing')
  assert.equal(board.arrivals.length, 0)
})

test('a safety stop or a lost link is shown even while a session is open', () => {
  const card = { activity: 'playing', turnover: null }
  assert.equal(cardPresentation(card, { key: 'safety_stop' }), 'safety_stop')
  assert.equal(cardPresentation(card, { key: 'offline' }), 'offline')
  assert.equal(cardPresentation(card, { key: 'operating' }), 'operating')
  assert.equal(cardPresentation({ activity: 'open' }, { key: 'standby' }), 'idle')
})

test('a linked machine that reports no session overrides an old open session, but not a new one or a stop', () => {
  const nowMs = now.getTime()
  const idle = { linkUp: true, treadmillState: 'USER_STANDBY', sessionActive: false }
  const old = { startTime: new Date(nowMs - 10 * 60 * 1000).toISOString() }
  const fresh = { startTime: new Date(nowMs - 10 * 1000).toISOString() }
  assert.equal(machineReportsIdle(idle, old, nowMs), true)
  assert.equal(machineReportsIdle(idle, fresh, nowMs), false)
  assert.equal(machineReportsIdle({ ...idle, linkUp: false }, old, nowMs), false)
  assert.equal(machineReportsIdle({ ...idle, treadmillState: 'OPERATING' }, old, nowMs), false)
  assert.equal(machineReportsIdle({ ...idle, safetyLatched: true }, old, nowMs), false)
})

test('a session left open in the cloud does not show a ready machine as playing', () => {
  const board = buildVenueBoard({
    now,
    timeZone: 'America/Chicago',
    machines: [{ instanceId: 'bay-1', displayName: 'Bay 1', linkUp: true, treadmillState: 'USER_STANDBY', sessionActive: false }],
    users: [{ userId: 'player-1', name: 'Alex Runner' }],
    sessions: [{ instanceId: 'bay-1', status: 'active', userId: 'player-1', startTime: '2026-11-18T20:00:00.000Z' }],
    reservations: [],
    incidents: [],
  })
  assert.equal(board.playing, 0)
})

test('UI-007: a machine that says it is running always has a stop, or sends staff to it', () => {
  const stamp = now.toISOString()
  const alone = machineLiveStatus({}, { linkUp: true, sessionActive: false, treadmillState: 'OPERATING', lastSeen: stamp }, now)
  assert.equal(alone.remoteStopAvailable, true)
  const lost = machineLiveStatus({}, { linkUp: false, sessionActive: true, treadmillState: 'OPERATING', lastSeen: new Date(now.getTime() - 45_000).toISOString() }, now)
  assert.equal(lost.key, 'link_down')
  assert.equal(lost.remoteStopAvailable, false)
  assert.match(lost.detail, /It was running\. Stop it at the machine/)
  const paused = machineLiveStatus({}, { linkUp: true, sessionActive: true, paused: true, treadmillState: 'USER_STANDBY', lastSeen: stamp }, now)
  assert.deepEqual([paused.key, paused.label, paused.remoteStopAvailable], ['operating', 'PAUSED', true])
})

test('SAFE-014: a gate that has not reported is not a pass', () => {
  assert.equal(gateStatus({}).ok, null)
  assert.equal(gateStatus({ dispatchGate: { heightCheck: 'unknown' } }).ok, null)
  assert.equal(gateStatus({ dispatchGate: { heightCheck: 'ok', sensedOk: true } }).reason, 'Gate OK')
  assert.equal(gateStatus({ dispatchGate: { sensedOk: false } }).ok, false)
})

const simple = (over) => buildVenueBoard({ now, timeZone: 'America/Chicago', users: [], sessions: [], reservations: [], ...over })
const at = (minutes) => new Date(now.getTime() + minutes * 60_000).toISOString()

test('UI-018: alerts count machines once, and figures are measured', () => {
  const board = simple({
    turnoverTargetSeconds: 0,
    machines: [
      { instanceId: 'm1', displayName: 'Bay 1', linkUp: true, safetyLatched: true, treadmillState: 'SAFETY_STOP', lastSeen: at(0) },
      { instanceId: 'm2', displayName: 'Bay 2', linkUp: true, treadmillState: 'USER_STANDBY', lastSeen: at(0) },
    ],
    incidents: [{ legalHold: true }, { legalHold: false }],
    reservations: [
      { slotId: 'a', resourceId: 'm2', userId: 'p', status: 'checked_in', sessionStatus: 'completed', source: 'walk_in', startTime: at(-120), endTime: at(-90) },
      { slotId: 'b', resourceId: 'm2', userId: 'p', status: 'booked', source: 'walk_in', startTime: at(90), endTime: at(120) },
      { slotId: 'c', resourceId: 'm2', userId: 'p', status: 'booked', startTime: at(150), endTime: at(180) },
    ],
  })
  // One stopped machine and one open incident.
  assert.equal(board.summary.alerts.actionNeeded, 2)
  assert.deepEqual(board.summary.alerts.items.map((item) => item.key), ['safety_stop'])
  assert.equal(board.openIncidents, 1)
  assert.equal(board.summary.bookings.walkIns, 1)
  assert.equal(board.summary.bookings.completed, 1)
  assert.equal(board.summary.turnover.averageSeconds, null)
  assert.equal(board.summary.turnover.targetSeconds, 0)
  assert.equal(simple({ machines: [{ instanceId: 'm', lastTurnoverSeconds: 90 }, { instanceId: 'n', lastTurnoverSeconds: null }] }).summary.turnover.averageSeconds, 90)
})

test('UI-022: a card names the block that closes the machine', () => {
  const machines = [{ instanceId: 'm1', displayName: 'Bay 1', linkUp: true, lastSeen: at(0) }]
  const blocked = simple({ machines, blocks: { m1: [{ type: 'maintenance', startTime: at(-10), endTime: at(50), reason: 'Belt' }] } }).cards[0].block
  assert.equal(blocked.now, true)
  assert.match(blocked.text, /^Maintenance until .* · Belt$/)
  assert.match(simple({ machines, blocks: { m1: [{ type: 'internal', startTime: at(30), endTime: at(60) }] } }).cards[0].block.text, /^Blocked at /)
  assert.equal(simple({ machines }).cards[0].block, null)
})

test('UI-022: the home title reads ready only when the treadmill has verified it', () => {
  assert.equal(readyStatus(null).ready, false)
  assert.equal(readyStatus({ mediaId: 'm' }).label, 'Install status not reported')
  assert.equal(readyStatus({ mediaId: 'm', deviceCount: 1, stagedDeviceCount: 0 }).label, 'Not installed')
  assert.equal(readyStatus({ mediaId: 'm', deviceCount: 2, stagedDeviceCount: 1 }).label, 'On 1 of 2 treadmills')
  assert.equal(readyStatus({ mediaId: 'm', deviceCount: 1, stagedDeviceCount: 1 }).ready, true)
})
