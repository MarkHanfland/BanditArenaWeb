import test from 'node:test'
import assert from 'node:assert/strict'
import { activePlaySeconds, buildDashboardStatus, formatDurationWords } from './dashboardStatus.js'

test('duration words match the cycle clock', () => {
  assert.equal(formatDurationWords(135), '2m 15s')
  assert.equal(formatDurationWords(240), '4m 00s')
})

test('home shows the player name', () => {
  const status = buildDashboardStatus({ profile: 'home', active: true, playerName: 'Test User' })
  assert.equal(status.player.primary, 'Test User')
  assert.equal(status.player.secondary, '')
  assert.equal(status.player.badge, '')
})

test('booking shows the reservation window and a group badge', () => {
  const status = buildDashboardStatus({
    profile: 'booking',
    active: true,
    playerName: 'Alex',
    reservationStart: '2026-12-04T20:00:00.000Z',
    reservationEnd: '2026-12-04T20:30:00.000Z',
    timeZone: 'America/Chicago',
    groupId: 'group-1',
    groupName: 'Friday Crew',
  })
  assert.equal(status.player.primary, 'Alex')
  assert.equal(status.player.secondary, '2:00 PM – 2:30 PM')
  assert.equal(status.player.badge, 'Friday Crew')
  assert.equal(status.media.groupLocked, true)
})

test('a solo booking run has no group badge and no lock', () => {
  const status = buildDashboardStatus({
    profile: 'booking',
    active: true,
    playerName: 'Alex',
    reservationStart: '2026-12-04T20:00:00.000Z',
    reservationEnd: '2026-12-04T20:30:00.000Z',
    timeZone: 'America/Chicago',
  })
  assert.equal(status.player.badge, '')
  assert.equal(status.media.groupLocked, false)
})

test('theme park shows the group badge and leaves the session clock to the dashboard', () => {
  const named = buildDashboardStatus({
    profile: 'theme_park',
    active: true,
    cycleElapsedSec: 135,
    cycleLengthMinutes: 4,
    partyLabel: 'GP-06 · Pink Group (Machine 2 of 3)',
    partyColor: '#ec407a',
  })
  assert.equal(named.player.primary, 'GP-06 · Pink Group (Machine 2 of 3)')
  assert.equal(named.player.partyColor, '#ec407a')
  assert.equal(named.player.secondary, '')
  const empty = buildDashboardStatus({
    profile: 'theme_park',
    active: false,
    venueTitle: 'Alpine Trail Run',
  })
  assert.equal(empty.player.primary, 'None · Ready to Board')
  assert.equal(empty.media.title, 'Alpine Trail Run (Venue Fixed)')
})

test('training shows the trainee and cohort', () => {
  const status = buildDashboardStatus({
    profile: 'training',
    active: true,
    playerName: 'Jordan Hale',
    cohortName: 'Alpha Cohort',
  })
  assert.equal(status.player.primary, 'Jordan Hale')
  assert.equal(status.player.secondary, 'Alpha Cohort')
})

test('active play leaves out pauses and safety stops for the current title', () => {
  const seconds = activePlaySeconds({
    mediaId: 'alpine',
    elapsedSec: 120,
    timeline: {
      titleEvents: [
        { type: 'title.started', mediaId: 'alpine', t: 0 },
        { type: 'title.stopped', mediaId: 'alpine', t: 40 },
        { type: 'title.started', mediaId: 'alpine', t: 50 },
      ],
      safetyEvents: [
        { type: 'PAUSE', startTime: 10, endTime: 20 },
        { type: 'SAFETY_STOP', startTime: 70, endTime: 80 },
      ],
    },
  })
  assert.equal(seconds, 90)
})

test('a hold that has not reached the timeline yet is left out of active play', () => {
  const seconds = activePlaySeconds({
    mediaId: 'alpine',
    elapsedSec: 100,
    heldFromSec: 80,
    timeline: { titleEvents: [{ type: 'title.started', mediaId: 'alpine', t: 0 }] },
  })
  assert.equal(seconds, 80)
})

test('current media shows the title, play time, and group lock', () => {
  const status = buildDashboardStatus({
    profile: 'booking',
    active: true,
    playerName: 'Alex',
    mediaId: 'alpine',
    mediaName: 'Alpine Trail Run',
    mediaImage: 'https://example.com/alpine.jpg',
    playSeconds: 135,
    groupId: 'group-1',
  })
  assert.equal(status.media.title, 'Alpine Trail Run')
  assert.equal(status.media.image, 'https://example.com/alpine.jpg')
  assert.equal(status.media.playLabel, '2m 15s')
  assert.equal(status.media.groupLocked, true)
  assert.equal(status.player.badge, 'Group')
})
