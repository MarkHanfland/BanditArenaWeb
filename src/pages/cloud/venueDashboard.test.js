import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildVenueBoard,
  commandLabel,
  healthLabel,
  hoursLine,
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
      { instanceId: 'bay-2', displayName: 'Bay 2', healthState: 'healthy', localApiUrl: 'http://10.0.0.2:9724' },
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