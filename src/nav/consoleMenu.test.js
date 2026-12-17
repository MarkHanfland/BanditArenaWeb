import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MENU_GROUP,
  MENU_SCOPE,
  MENU_PILLARS,
  MENU_LEAF_CATALOG,
  FUTURE_MENU_LEAVES,
  buildMenuGroups,
  findGroupIdForItem,
  firstCloudLanding,
  initialExpandedGroupIds,
  isMenuItemImplemented,
} from './consoleMenu.js'

test('three pillars: This venue, Fleet & field, Admin Center', () => {
  const venue = MENU_PILLARS.find((p) => p.id === MENU_GROUP.VENUE)
  const fleet = MENU_PILLARS.find((p) => p.id === MENU_GROUP.FLEET)
  const org = MENU_PILLARS.find((p) => p.id === MENU_GROUP.ORGANIZATION)
  assert.equal(org.label, 'Admin Center')
  assert.ok(venue.itemIds.includes('venue'))
  assert.ok(venue.itemIds.includes('reservations'))
  assert.ok(fleet.itemIds.includes('fleet'))
  assert.ok(fleet.itemIds.includes('diagnostics'))
  assert.deepEqual(org.itemIds, [
    'media-catalog',
    'staff',
    'onboarding',
    'billing',
    'accounts',
    'organizations',
    'subscriptions',
    'pricing',
    'usage',
    'revenue-analytics',
    'roles',
    'integrations',
    'branding',
    'service-logs',
    'venue-simulator',
    'audit',
  ])
  assert.equal(MENU_LEAF_CATALOG.find((l) => l.id === 'onboarding')?.groupId, MENU_GROUP.ORGANIZATION)
  assert.equal(MENU_LEAF_CATALOG.find((l) => l.id === 'media')?.scope, MENU_SCOPE.VENUE)
})

test('initialExpandedGroupIds opens This venue', () => {
  assert.deepEqual([...initialExpandedGroupIds()], [MENU_GROUP.VENUE])
})

test('buildMenuGroups includes Admin Center when items provided', () => {
  const itemsById = Object.fromEntries(
    MENU_LEAF_CATALOG.map((leaf) => [leaf.id, { id: leaf.id, implemented: leaf.implemented }]),
  )
  const groups = buildMenuGroups(itemsById)
  const admin = groups.find((g) => g.id === MENU_GROUP.ORGANIZATION)
  assert.equal(admin.label, 'Admin Center')
  assert.equal(admin.items[0].id, 'media-catalog')
  assert.equal(admin.items.length, 16)
})

test('firstCloudLanding skips unimplemented leaves', () => {
  const groups = [
    {
      id: MENU_GROUP.VENUE,
      items: [
        { id: 'sessions', implemented: false },
        { id: 'users', implemented: true },
      ],
    },
  ]
  assert.deepEqual(firstCloudLanding(groups), {
    groupId: MENU_GROUP.VENUE,
    itemId: 'users',
  })
  assert.equal(findGroupIdForItem(groups, 'users'), MENU_GROUP.VENUE)
})

test('FUTURE_MENU_LEAVES and implemented flags match catalog', () => {
  assert.equal(isMenuItemImplemented('fleet'), true)
  assert.equal(isMenuItemImplemented('sessions'), true)
  assert.equal(isMenuItemImplemented('service-logs'), true)
  assert.equal(isMenuItemImplemented('support'), true)
  assert.equal(isMenuItemImplemented('notifications'), false)
  assert.ok(FUTURE_MENU_LEAVES[MENU_GROUP.VENUE].some((l) => l.id === 'notifications'))
  assert.ok(!FUTURE_MENU_LEAVES[MENU_GROUP.VENUE]?.some((l) => l.id === 'sessions'))
  assert.equal(isMenuItemImplemented('audit'), true)
  assert.ok(FUTURE_MENU_LEAVES[MENU_GROUP.ORGANIZATION].some((l) => l.id === 'roles'))
  assert.equal(
    MENU_LEAF_CATALOG.filter((l) => !l.implemented).length,
    Object.values(FUTURE_MENU_LEAVES).flat().length,
  )
})