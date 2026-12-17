import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildMenuGroups,
  leafAllowedForProfile,
  leafLabelForProfile,
  HOME_VENUE_LEAF_IDS,
  MENU_LEAF_CATALOG,
  MENU_SCOPE,
  scheduleFlowMenuId,
} from './consoleMenu.js'

test('UI-022 schedule/flow leaves follow policy profile', () => {
  assert.equal(scheduleFlowMenuId('booking'), 'reservations')
  assert.equal(scheduleFlowMenuId('theme_park'), null)
  assert.equal(scheduleFlowMenuId('training'), 'cohorts')
  assert.equal(scheduleFlowMenuId('home'), null)

  const reservations = MENU_LEAF_CATALOG.find((l) => l.id === 'reservations')
  const liveQueue = MENU_LEAF_CATALOG.find((l) => l.id === 'live-queue')
  const cohorts = MENU_LEAF_CATALOG.find((l) => l.id === 'cohorts')
  assert.equal(leafAllowedForProfile(reservations, 'booking'), true)
  assert.equal(leafAllowedForProfile(reservations, 'theme_park'), false)
  assert.equal(leafAllowedForProfile(liveQueue, 'theme_park'), false)
  const machines = MENU_LEAF_CATALOG.find((l) => l.id === 'venue-machines')
  const venue = MENU_LEAF_CATALOG.find((l) => l.id === 'venue')
  const settings = MENU_LEAF_CATALOG.find((l) => l.id === 'venue-configuration')
  assert.equal(leafAllowedForProfile(machines, 'theme_park'), true)
  assert.equal(leafLabelForProfile(venue, 'theme_park'), 'Live Queue')
  assert.equal(leafLabelForProfile(settings, 'theme_park'), 'Venue Settings')
  // One machine of a Booking or Training venue can run as a ride, which needs the queue.
  assert.equal(leafAllowedForProfile(liveQueue, 'booking'), false)
  assert.equal(leafAllowedForProfile(liveQueue, 'booking', { hasRide: true }), true)
  assert.equal(leafAllowedForProfile(liveQueue, 'training', { hasRide: true }), true)
  assert.equal(leafAllowedForProfile(liveQueue, 'home', { hasRide: true }), false)
  assert.equal(leafAllowedForProfile(machines, 'booking'), true)
  assert.equal(leafAllowedForProfile(cohorts, 'training'), true)
  assert.equal(cohorts.implemented, true)
  assert.equal(liveQueue.implemented, true)
})

test('UI-022 home rail uses household labels and omits commercial venue leaves', () => {
  const venue = MENU_LEAF_CATALOG.find((l) => l.id === 'venue')
  const machines = MENU_LEAF_CATALOG.find((l) => l.id === 'venue-machines')
  const users = MENU_LEAF_CATALOG.find((l) => l.id === 'users')
  const staff = MENU_LEAF_CATALOG.find((l) => l.id === 'staff')
  const fleet = MENU_LEAF_CATALOG.find((l) => l.id === 'fleet')
  const accounts = MENU_LEAF_CATALOG.find((l) => l.id === 'accounts')
  assert.equal(leafLabelForProfile(venue, 'home'), 'My Treadmill')
  assert.equal(leafLabelForProfile(machines, 'home'), 'Machines')
  assert.equal(leafLabelForProfile(users, 'home'), 'Household Players')
  assert.equal(leafLabelForProfile(MENU_LEAF_CATALOG.find((l) => l.id === 'venue-configuration'), 'home'), 'Venue Settings')
  assert.equal(leafAllowedForProfile(venue, 'home'), true)
  assert.equal(leafAllowedForProfile(machines, 'home'), true)
  assert.equal(leafAllowedForProfile(users, 'home'), true)
  assert.equal(leafAllowedForProfile(staff, 'home'), false)
  assert.equal(leafAllowedForProfile(staff, 'theme_park'), true)
  assert.equal(staff.scope, MENU_SCOPE.ROOT)
  assert.equal(leafAllowedForProfile(fleet, 'home'), false)
  assert.equal(leafAllowedForProfile(accounts, 'home'), false)
  assert.equal(leafAllowedForProfile(fleet, 'home', { keepOrgFleet: true }), true)
  assert.equal(leafAllowedForProfile(accounts, 'home', { keepOrgFleet: true }), true)

  const itemsById = Object.fromEntries(
    MENU_LEAF_CATALOG.map((leaf) => [leaf.id, { id: leaf.id, label: leaf.label, implemented: leaf.implemented }]),
  )
  const groups = buildMenuGroups(itemsById, { policyProfile: 'home' })
  assert.equal(groups[0].label, 'This household')
  assert.deepEqual(groups[0].items.map((item) => item.id), [
    'venue',
    'venue-machines',
    'users',
    'incidents',
    'venue-configuration',
  ])
  assert.equal(groups[0].items[0].label, 'My Treadmill')
  assert.equal(groups.some((group) => group.id === 'organization'), false)
  assert.equal(groups.some((group) => group.id === 'fleet'), false)
  const oneMachine = buildMenuGroups(itemsById, { policyProfile: 'home', machineCount: 1 })
  assert.equal(oneMachine[0].items.some((item) => item.id === 'venue-machines'), false)
  const billing = MENU_LEAF_CATALOG.find((l) => l.id === 'billing')
  assert.equal(leafAllowedForProfile(billing, 'home'), false)
})

test('a home venue rail comes from the allowlist, not from leaf.policyProfiles', () => {
  // Many catalog rows read policyProfiles: ['booking', 'theme_park', 'training'], which looks like
  // it excludes home. It does not: the home branch never reads the field. Pin that down so a
  // later reader does not "fix" the arrays and expect the rail to change.
  const venueLeaves = MENU_LEAF_CATALOG.filter((l) => l.scope === MENU_SCOPE.VENUE)
  for (const leaf of venueLeaves) {
    const allowed = leafAllowedForProfile(leaf, 'home')
    assert.equal(allowed, HOME_VENUE_LEAF_IDS.has(leaf.id), `home rail for ${leaf.id}`)
    // Naming home in the array makes no difference either way.
    const withHome = leafAllowedForProfile(
      { ...leaf, policyProfiles: [...(leaf.policyProfiles || []), 'home'] },
      'home',
    )
    assert.equal(withHome, allowed, `adding home to policyProfiles changed ${leaf.id}`)
  }
})
