/**
 * Console information architecture (FR-SW-UI-008 / FR-SW-UI-009).
 * Three levels: This venue, Fleet & field, Organization. Roadmap leaves stay visible but disabled.
 */

export const MENU_SCOPE = {
  VENUE: 'venue',
  FLEET: 'fleet',
  ROOT: 'root',
}

export const MENU_GROUP = {
  VENUE: 'venue',
  FLEET: 'fleet',
  ORGANIZATION: 'organization',
}

/**
 * Canonical leaf catalog. `implemented: false` → visible but disabled in the sidebar.
 */
export const MENU_LEAF_CATALOG = [
  // This venue
  { id: 'venue', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Venue', implemented: true },
  { id: 'venue-machines', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Machines', implemented: true },
  { id: 'reservations', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Reservations', implemented: true },
  { id: 'venue-hours', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Venue hours', implemented: true },
  { id: 'venue-configuration', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Venue Configuration', implemented: true },
  { id: 'users', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Enrollment / Check-In', implemented: true },
  { id: 'staff', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Staff Management', implemented: true },
  { id: 'sessions', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Session History', implemented: true },
  { id: 'incidents', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Safety incidents', implemented: true },
  { id: 'media', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Experience Library', implemented: true },
  { id: 'cohorts', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Instructor cohorts', implemented: false, phase: 'Beta 2' },
  { id: 'notifications', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Notifications', implemented: false, phase: 'Beta 1' },
  { id: 'media-uploads', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Media Uploads', implemented: false, phase: 'Beta 1' },
  { id: 'session-recordings', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Session Recordings', implemented: false, phase: 'Beta 1' },
  { id: 'experience-analytics', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Experience Performance', implemented: false, phase: 'Beta 1' },
  // Fleet & field
  { id: 'fleet', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Treadmills / Devices', implemented: true },
  { id: 'firmware', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Firmware & Updates', implemented: false, phase: 'Beta 1' },
  { id: 'diagnostics', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Diagnostics & Health', implemented: false, phase: 'Beta 1' },
  { id: 'support', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Support & Maintenance', implemented: true },
  { id: 'network', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Network & Connectivity', implemented: false, phase: 'Beta 2' },
  { id: 'device-analytics', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Device Analytics', implemented: false, phase: 'Beta 1' },
  // Organization
  { id: 'onboarding', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Onboarding', implemented: true },
  { id: 'billing', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Payments & Billing', implemented: true },
  { id: 'accounts', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Customers / Operators / Venues', implemented: true },
  { id: 'organizations', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Organizations', implemented: false, phase: 'Beta 2' },
  { id: 'subscriptions', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Subscriptions', implemented: false, phase: 'Beta 1' },
  { id: 'pricing', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Pricing Rules', implemented: false, phase: 'Beta 1' },
  { id: 'usage', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Usage Analytics', implemented: true },
  { id: 'revenue-analytics', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Revenue Analytics', implemented: false, phase: 'Beta 2' },
  { id: 'roles', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Roles & Permissions', implemented: false, phase: 'Beta 2' },
  { id: 'integrations', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Integrations (API, Webhooks)', implemented: false, phase: 'Beta 2' },
  { id: 'branding', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Branding & Customization', implemented: false, phase: 'Beta 2' },
  { id: 'service-logs', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Service Logs', implemented: true, phase: 'Alpha' },
  { id: 'audit', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Audit Logs', implemented: false, phase: 'Beta 2' },
]

export const MENU_ITEM_LABELS = Object.fromEntries(
  MENU_LEAF_CATALOG.map((leaf) => [leaf.id, leaf.label]),
)

export const IMPLEMENTED_MENU_IDS = new Set(
  MENU_LEAF_CATALOG.filter((leaf) => leaf.implemented).map((leaf) => leaf.id),
)

const leafScope = (leafId) => MENU_LEAF_CATALOG.find((leaf) => leaf.id === leafId)?.scope

export function isVenueScopedMenuId(menuId) {
  return leafScope(menuId) === MENU_SCOPE.VENUE
}

/** @deprecated Prefer MENU_LEAF_CATALOG; kept for tests that listed roadmap-only leaves. */
export const FUTURE_MENU_LEAVES = MENU_LEAF_CATALOG.filter((leaf) => !leaf.implemented).reduce(
  (acc, leaf) => {
    if (!acc[leaf.groupId]) acc[leaf.groupId] = []
    acc[leaf.groupId].push({ id: leaf.id, label: leaf.label, phase: leaf.phase })
    return acc
  },
  {},
)

/** Pillar definitions: itemIds derived from the leaf catalog. */
export const MENU_PILLARS = [
  {
    id: MENU_GROUP.VENUE,
    label: 'This venue',
    expandByDefaultWhenOnline: false,
    itemIds: MENU_LEAF_CATALOG.filter((l) => l.groupId === MENU_GROUP.VENUE).map((l) => l.id),
  },
  {
    id: MENU_GROUP.FLEET,
    label: 'Fleet & field',
    expandByDefaultWhenOnline: false,
    itemIds: MENU_LEAF_CATALOG.filter((l) => l.groupId === MENU_GROUP.FLEET).map((l) => l.id),
  },
  {
    id: MENU_GROUP.ORGANIZATION,
    label: 'Organization',
    expandByDefaultWhenOnline: false,
    itemIds: MENU_LEAF_CATALOG.filter((l) => l.groupId === MENU_GROUP.ORGANIZATION).map((l) => l.id),
  },
]

/**
 * @param {Record<string, object>} itemsById - map of menu item id → item descriptor
 * @returns {Array<{ id: string, label: string, expandByDefaultWhenOnline: boolean, items: object[] }>}
 */
export function buildMenuGroups(itemsById) {
  return MENU_PILLARS.map((pillar) => ({
    id: pillar.id,
    label: pillar.label,
    expandByDefaultWhenOnline: pillar.expandByDefaultWhenOnline,
    items: pillar.itemIds.map((id) => itemsById[id]).filter(Boolean),
  })).filter((group) => group.items.length > 0)
}

export function initialExpandedGroupIds() {
  return new Set([MENU_GROUP.VENUE])
}

/**
 * @param {Array<{ id: string, items: Array<{ id: string }> }>} groups
 * @param {string} itemId
 * @returns {string | null}
 */
export function findGroupIdForItem(groups, itemId) {
  const group = groups.find((g) => g.items.some((item) => item.id === itemId))
  return group?.id || null
}

/**
 * First navigable (implemented) cloud menu item.
 * @param {Array<{ id: string, items: Array<{ id: string, implemented?: boolean }> }>} groups
 * @returns {{ groupId: string, itemId: string } | null}
 */
export function firstCloudLanding(groups) {
  for (const group of groups) {
    const first = group.items.find((item) => item.implemented !== false)
    if (first) {
      return { groupId: group.id, itemId: first.id }
    }
  }
  return null
}

export function isMenuItemImplemented(itemId) {
  return IMPLEMENTED_MENU_IDS.has(itemId)
}

const idsInScope = (...scopes) =>
  MENU_LEAF_CATALOG.filter((leaf) => scopes.includes(leaf.scope)).map((leaf) => leaf.id)

export const MENU_IDS_BY_SCOPE = {
  venue: idsInScope(MENU_SCOPE.VENUE),
  fleet: idsInScope(MENU_SCOPE.FLEET),
  root: idsInScope(MENU_SCOPE.ROOT),
}