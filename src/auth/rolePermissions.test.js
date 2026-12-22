import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canOperateDevice,
  cloudCapabilities,
  deriveUserRole,
  fleetVenueGated,
  getAllowedMenuIds,
  landingMenuId,
} from './rolePermissions.js'

const as = (...groups) => ({ groups })
const menus = (...groups) => new Set(getAllowedMenuIds(as(...groups)))

// FR-SW-UI-014: each role in the FR-SW-AUTH-001 table sees only its permitted menus.
test('Front Desk sees reservations, Player lookup, and incidents only', () => {
  assert.deepEqual([...menus('bandit-front-desk')].sort(), ['incidents', 'reservations', 'users', 'venue'])
  assert.ok(!menus('bandit-front-desk').has('venue-configuration'))
  assert.ok(!menus('bandit-front-desk').has('audit'))
  assert.ok(!menus('bandit-front-desk').has('notifications'))
})

test('Billing Admin sees billing and the Admin Center media catalog', () => {
  assert.deepEqual([...menus('bandit-billing-admin')].sort(), ['billing', 'media-catalog'])
  assert.ok(!menus('bandit-billing-admin').has('media'))
})

test('Account Owner sees venue pages, billing, incidents and audit, but no fleet pages', () => {
  const m = menus('bandit-account-owner')
  for (const id of ['onboarding', 'reservations', 'users', 'staff', 'sessions', 'media', 'media-catalog', 'billing', 'usage', 'incidents', 'audit']) {
    assert.ok(m.has(id), `account owner sees ${id}`)
  }
  for (const id of ['fleet', 'diagnostics', 'support', 'accounts']) {
    assert.ok(!m.has(id), `account owner does not see ${id}`)
  }
})

test('Venue Administrator sees venue pages, no billing or fleet', () => {
  const m = menus('bandit-venue-admin')
  assert.ok(m.has('venue') && m.has('reservations') && m.has('staff') && m.has('venue-configuration') && m.has('venue-machines') && m.has('media'))
  assert.ok(!m.has('media-catalog'))
  assert.ok(!m.has('dashboard'))
  assert.ok(!m.has('billing') && !m.has('fleet') && !m.has('accounts') && !m.has('onboarding'))
})

test('Technician and Fleet Administrator see fleet pages, no business pages', () => {
  const tech = menus('bandit-technician')
  assert.ok(tech.has('support') && tech.has('diagnostics') && !tech.has('media') && !tech.has('media-catalog') && !tech.has('reservations'))
  const fleet = menus('bandit-fleet-admin')
  assert.ok(fleet.has('fleet') && !fleet.has('reservations') && !fleet.has('staff'))
  assert.ok(!fleet.has('audit'), 'Fleet Administrator cannot call the audit trail')
})

test('Organization Admin, Instructor and Support Agent see only their own chrome', () => {
  assert.deepEqual([...menus('bandit-org-admin')], ['organizations'])
  assert.deepEqual([...menus('bandit-instructor')].sort(), ['cohorts', 'sessions', 'venue'])
  assert.deepEqual([...menus('bandit-support')], ['support'], 'G-157: the Support page, to ask for and use customer access')
})

test('Operator sees the venue dashboard and this venue experience library', () => {
  assert.deepEqual([...menus('bandit-operator')].sort(), ['media', 'venue'])
  assert.ok(!menus('bandit-operator').has('media-catalog'))
})

test('a staff member with several roles sees the union', () => {
  const m = menus('bandit-front-desk', 'bandit-technician')
  assert.ok(m.has('reservations') && m.has('support'))
  assert.equal(deriveUserRole(as('bandit-front-desk', 'bandit-technician')), 'front-desk')
})

// PM review (UI-014): device chrome (status band, Safety Stop) only for roles with a Local Device menu.
test('device chrome is hidden because the console is cloud-only', () => {
  for (const group of ['bandit-operator', 'bandit-venue-admin', 'bandit-technician', 'bandit-fleet-admin', 'bandit-cloud-admin', 'bandit-front-desk', 'bandit-account-owner']) {
    assert.equal(canOperateDevice(as(group)), false, `${group} uses the remote machine page`)
  }
})

test('capabilities follow the ownership chains', () => {
  const owner = cloudCapabilities(as('bandit-account-owner'))
  assert.ok(owner.accountOwner && owner.venueAdmin && owner.billingAdmin && owner.frontDesk)
  assert.ok(!owner.fleetAdmin && !owner.technician)
  assert.equal(owner.canUseVenueSimulator, false)
  const admin = cloudCapabilities(as('bandit-cloud-admin'))
  assert.equal(admin.cloudAdmin, true)
  assert.equal(admin.canUseVenueSimulator, true)
  const billing = cloudCapabilities(as('bandit-billing-admin'))
  assert.ok(billing.billingAdmin && !billing.venueAdmin && !billing.frontDesk)
  const desk = cloudCapabilities(as('bandit-front-desk'))
  assert.ok(desk.frontDesk && !desk.venueAdmin && desk.runsMachines)
  const operator = cloudCapabilities(as('bandit-operator'))
  assert.ok(operator.runsMachines && !operator.frontDesk && !operator.venueAdmin)
  assert.ok(!billing.runsMachines)
  const instructor = cloudCapabilities(as('bandit-instructor'))
  assert.ok(instructor.runsMachines && !instructor.frontDesk && !instructor.venueAdmin)
})

// FR-SW-UI-018: each role lands on the first page of its job.
test('each role lands on the page its job needs', () => {
  const landing = {
    'bandit-operator': 'venue',
    'bandit-venue-admin': 'venue',
    'bandit-cloud-admin': 'venue',
    'bandit-front-desk': 'venue',
    'bandit-account-owner': 'onboarding',
    'bandit-billing-admin': 'billing',
    'bandit-fleet-admin': 'fleet',
    'bandit-technician': 'support',
  }
  for (const [group, page] of Object.entries(landing)) {
    assert.equal(landingMenuId(as(group)), page, group + ' lands on ' + page)
  }
})

test('the primary role decides the landing for a user with several roles', () => {
  assert.equal(landingMenuId(as('bandit-front-desk', 'bandit-technician')), 'venue')
  assert.equal(landingMenuId(as('bandit-fleet-admin', 'bandit-front-desk')), 'venue')
})

test('FR-SW-UI-016: a finished checklist sends the Account Owner to the venue dashboard', () => {
  assert.equal(landingMenuId(as('bandit-account-owner'), { onboardingComplete: true }), 'venue')
})

test('Cloud Administrator keeps Media Catalog on every venue mode', () => {
  for (const profile of ['booking', 'theme_park', 'training', 'home']) {
    const ids = getAllowedMenuIds(as('bandit-cloud-admin'), { policyProfile: profile })
    assert.ok(ids.includes('media-catalog'), profile)
  }
  const bracketed = getAllowedMenuIds({ groups: ['[bandit-cloud-admin]'] }, { policyProfile: 'theme_park' })
  assert.ok(bracketed.includes('media-catalog'))
})

test('Staff & roles stays available on a theme-park venue', () => {
  const cloud = new Set(getAllowedMenuIds(as('bandit-cloud-admin'), { policyProfile: 'theme_park' }))
  const venue = new Set(getAllowedMenuIds(as('bandit-venue-admin'), { policyProfile: 'theme_park' }))
  assert.ok(cloud.has('staff') && cloud.has('accounts') && cloud.has('media') && cloud.has('media-catalog'))
  assert.ok(venue.has('staff') && venue.has('media') && !venue.has('accounts') && !venue.has('media-catalog'))
})

test('UI-022 home lands on My Treadmill and hides commercial venue leaves', () => {
  const home = new Set(getAllowedMenuIds(as('bandit-venue-admin'), { policyProfile: 'home' }))
  assert.ok(home.has('venue') && home.has('venue-machines') && home.has('users'))
  assert.ok(home.has('incidents') && home.has('venue-configuration'))
  assert.ok(!home.has('reservations') && !home.has('staff') && !home.has('media'))
  assert.ok(!home.has('accounts') && !home.has('fleet'))
  assert.equal(
    landingMenuId(as('bandit-venue-admin'), { policyProfile: 'home' }),
    'venue',
  )
  assert.equal(
    landingMenuId(as('bandit-account-owner'), { policyProfile: 'home', onboardingComplete: true }),
    'venue',
  )
  assert.equal(
    landingMenuId(as('bandit-cloud-admin'), { policyProfile: 'home' }),
    'venue',
  )
  const cloudHome = new Set(getAllowedMenuIds(as('bandit-cloud-admin'), { policyProfile: 'home' }))
  assert.ok(cloudHome.has('venue') && cloudHome.has('venue-machines') && cloudHome.has('accounts'))
})

test('Fleet Administrator venue menus stay hidden until a venue is chosen', () => {
  assert.equal(fleetVenueGated(['bandit-fleet-admin']), true)
  assert.equal(fleetVenueGated(['bandit-fleet-admin', 'bandit-venue-admin']), false)
  const withoutVenue = [...getAllowedMenuIds(as('bandit-fleet-admin'))]
  assert.ok(withoutVenue.includes('fleet'))
  assert.ok(!withoutVenue.includes('venue-configuration'))
  const withVenue = [...getAllowedMenuIds(as('bandit-fleet-admin'), { venueId: 'venue-demo-001' })]
  assert.ok(withVenue.includes('venue-configuration'))
})
test('G-157: a Support Agent using customer access also sees that customer\'s venue, machines and sessions', async () => {
  const { startSupportAccess, endSupportSession } = await import('../api/cloud/supportSession.js')
  const expiresAt = new Date(Date.now() + 3_600_000).toISOString()
  startSupportAccess({ grantId: 'sag-1', tenantId: 'operator-a', ticketId: 'ticket-1', expiresAt })
  try {
    assert.deepEqual([...menus('bandit-support')].sort(), ['sessions', 'support', 'venue', 'venue-machines'])
    assert.ok(!menus('bandit-front-desk').has('sessions'), 'only a Support Agent gains the pages')
  } finally {
    endSupportSession()
  }
  assert.deepEqual([...menus('bandit-support')], ['support'], 'ending the access takes the pages away')
})
