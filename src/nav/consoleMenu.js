/**
 * Console information architecture (FR-SW-UI-008 / FR-SW-UI-009).
 * Three levels: This venue, Fleet & field, Admin Center. Roadmap leaves stay visible but disabled.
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

/** FR-SW-UI-022 home rail: household operations (no calendar / commercial clutter). */
export const HOME_VENUE_LEAF_IDS = new Set([
  'venue',
  'venue-machines',
  'users',
  'incidents',
  'venue-configuration',
])

/** Org leaves for a pure household console (owners / venue staff without fleet/cloud roles). */
export const HOME_ORG_LEAF_IDS = new Set([
  'onboarding',
  'billing',
  'usage',
])

/** Roles that keep Admin Center / Fleet chrome while a home venue is selected. */
export const HOME_KEEP_ORG_FLEET_ROLES = new Set([
  'cloud-admin',
  'fleet-admin',
  'billing-admin',
  'technician',
  'developer',
  'support',
])

const HOME_LABELS = {
  venue: 'My Treadmill',
  'venue-machines': 'Machines',
  users: 'Household Players',
  incidents: 'Safety Incidents',
  'venue-configuration': 'Venue Settings',
  billing: 'Entitlements',
  onboarding: 'User Info',
}

/**
 * Canonical leaf catalog. `implemented: false` → visible but disabled in the sidebar.
 *
 * `policyProfiles` lists the commercial profiles a leaf belongs to: booking, theme_park, training.
 * It says nothing about `home`, and the many rows reading `['booking', 'theme_park', 'training']`
 * are not excluding home — `leafAllowedForProfile` decides a home venue's rail entirely from
 * HOME_VENUE_LEAF_IDS / HOME_ORG_LEAF_IDS and never reads `policyProfiles` for it. Adding
 * 'home' to one of these arrays changes nothing; to show a leaf on a home venue, name it in
 * HOME_VENUE_LEAF_IDS.
 */
export const MENU_LEAF_CATALOG = [
  // This venue
  { id: 'venue', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Venue Dashboard', implemented: true },
  { id: 'venue-machines', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Machines', implemented: true },
  { id: 'reservations', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Reservations', implemented: true, policyProfiles: ['booking'] },
  { id: 'live-queue', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Live Queue', implemented: true, policyProfiles: ['theme_park'] },
  { id: 'cohorts', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Cohort Roster', implemented: true, policyProfiles: ['training'] },
  { id: 'venue-hours', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Venue hours', implemented: true, policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'venue-configuration', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Venue Settings', implemented: true },
  { id: 'users', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Enrollment / Check-In', implemented: true, policyProfiles: ['booking', 'training', 'home'] },
  { id: 'media-catalog', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Media Catalog', implemented: true },
  { id: 'staff', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Staff & roles', implemented: true, policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'sessions', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Session History', implemented: true, policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'incidents', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Safety incidents', implemented: true },
  { id: 'media', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Experience Library', implemented: true, policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'notifications', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Notifications', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'media-uploads', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Media Uploads', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'session-recordings', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Session Recordings', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'experience-analytics', groupId: MENU_GROUP.VENUE, scope: MENU_SCOPE.VENUE, label: 'Experience Performance', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  // Fleet & field
  { id: 'fleet', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Treadmills / Devices', implemented: true, policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'firmware', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Firmware & Updates', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'diagnostics', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Diagnostics & Health', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'support', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Support & Maintenance', implemented: true, policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'network', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Network & Connectivity', implemented: false, phase: 'Beta 2', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'device-analytics', groupId: MENU_GROUP.FLEET, scope: MENU_SCOPE.FLEET, label: 'Device Analytics', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  // Admin Center. Media Catalog has no venue-mode list: it is the customer's catalog, so a
  // selected home or theme-park venue must not drop it for Cloud Administrator.
  { id: 'onboarding', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Onboarding', implemented: true },
  { id: 'billing', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Payments & Billing', implemented: true },
  { id: 'accounts', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Customers & Venues', implemented: true, policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'organizations', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Organizations', implemented: false, phase: 'Beta 2', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'subscriptions', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Subscriptions', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'pricing', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Pricing Rules', implemented: false, phase: 'Beta 1', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'usage', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Usage Analytics', implemented: true },
  { id: 'revenue-analytics', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Revenue Analytics', implemented: false, phase: 'Beta 2', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'roles', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Roles & Permissions', implemented: false, phase: 'Beta 2', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'integrations', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Integrations (API, Webhooks)', implemented: false, phase: 'Beta 2', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'branding', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Branding & Customization', implemented: false, phase: 'Beta 2', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'service-logs', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Service Logs', implemented: true, phase: 'Alpha', policyProfiles: ['booking', 'theme_park', 'training'] },
  { id: 'venue-simulator', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Venue Simulator', implemented: true, phase: 'Beta 2', policyProfiles: ['booking', 'theme_park', 'training', 'home'] },
  { id: 'audit', groupId: MENU_GROUP.ORGANIZATION, scope: MENU_SCOPE.ROOT, label: 'Audit Logs', implemented: false, phase: 'Beta 2', policyProfiles: ['booking', 'theme_park', 'training'] },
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
    label: 'Admin Center',
    expandByDefaultWhenOnline: false,
    itemIds: MENU_LEAF_CATALOG.filter((l) => l.groupId === MENU_GROUP.ORGANIZATION).map((l) => l.id),
  },
]

/**
 * @param {Record<string, object>} itemsById - map of menu item id → item descriptor
 * @param {{ policyProfile?: string }} [options]
 * @returns {Array<{ id: string, label: string, expandByDefaultWhenOnline: boolean, items: object[] }>}
 */
export function buildMenuGroups(itemsById, options = {}) {
  const profile = options.policyProfile || 'booking'
  const home = profile === 'home'
  const pillars = [
    {
      id: MENU_GROUP.VENUE,
      label: home ? 'This household' : 'This venue',
      expandByDefaultWhenOnline: home,
      itemIds: home
        ? ['venue', 'venue-machines', 'users', 'incidents', 'venue-configuration'].filter((id) => (
          id !== 'venue-machines' || !(Number.isFinite(options.machineCount) && options.machineCount <= 1)
        ))
        : MENU_LEAF_CATALOG.filter((l) => l.groupId === MENU_GROUP.VENUE).map((l) => l.id),
    },
    ...(home && !options.keepOrgFleet ? [] : [{
      id: MENU_GROUP.FLEET,
      label: 'Fleet & field',
      expandByDefaultWhenOnline: false,
      itemIds: MENU_LEAF_CATALOG.filter((l) => l.groupId === MENU_GROUP.FLEET).map((l) => l.id),
    }]),
    ...(home && !options.keepOrgFleet ? [] : [{
      id: MENU_GROUP.ORGANIZATION,
      label: 'Admin Center',
      expandByDefaultWhenOnline: false,
      itemIds: MENU_LEAF_CATALOG.filter((l) => l.groupId === MENU_GROUP.ORGANIZATION).map((l) => l.id),
    }]),
  ]
  return pillars.map((pillar) => ({
    id: pillar.id,
    label: pillar.label,
    expandByDefaultWhenOnline: pillar.expandByDefaultWhenOnline,
    items: pillar.itemIds.map((id) => {
      const item = itemsById[id]
      if (!item) return null
      return {
        ...item,
        label: leafLabelForProfile(item, profile),
      }
    }).filter(Boolean),
  })).filter((group) => group.items.length > 0)
}

export function leafLabelForProfile(leaf, policyProfile) {
  const profile = policyProfile || 'booking'
  if (profile === 'home' && HOME_LABELS[leaf?.id]) return HOME_LABELS[leaf.id]
  if (profile === 'theme_park' && leaf?.id === 'venue') return 'Live Queue'
  if (profile === 'theme_park' && leaf?.id === 'incidents') return 'Safety Incidents'
  if (profile === 'theme_park' && leaf?.id === 'venue-configuration') return 'Settings'
  return leaf?.label || leaf?.id
}

/**
 * FR-SW-UI-022: omit Schedule/Flow leaves that the venue policy profile does not use.
 * @param {object} leaf
 * @param {string} policyProfile
 * @param {{ keepOrgFleet?: boolean }} [options] - cloud/fleet roles keep org & fleet chrome on a home venue
 */
export function leafAllowedForProfile(leaf, policyProfile, options = {}) {
  if (!leaf) return false
  const profile = policyProfile || 'booking'
  // Theme park rail matches the dispatch board: Live Queue, Machines, Safety Incidents, Settings.
  // The Live Queue menu id is the same screen as the venue landing, so it stays off the rail.
  if (profile === 'theme_park' && leaf.scope === MENU_SCOPE.VENUE) {
    return ['venue', 'venue-machines', 'incidents', 'venue-configuration', 'media'].includes(leaf.id)
  }
  if (profile === 'home') {
    // A home rail is an allowlist, not a filter: `leaf.policyProfiles` is deliberately not
    // consulted here, so whether it names 'home' makes no difference.
    if (leaf.scope === MENU_SCOPE.VENUE) return HOME_VENUE_LEAF_IDS.has(leaf.id)
    if (options.keepOrgFleet) return true
    return false
  }
  if (!leaf.policyProfiles?.length) return true
  return leaf.policyProfiles.includes(profile)
}

export function scheduleFlowMenuId(policyProfile) {
  const profile = policyProfile || 'booking'
  if (profile === 'theme_park') return null
  if (profile === 'training') return 'cohorts'
  if (profile === 'home') return null
  return 'reservations'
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

/** Admin Center leaves cover every venue of the customer. They do not follow the selected venue. */
export function isAdminCenterMenu(itemId) {
  return MENU_LEAF_CATALOG.find((leaf) => leaf.id === itemId)?.groupId === MENU_GROUP.ORGANIZATION
}

const idsInScope = (...scopes) =>
  MENU_LEAF_CATALOG.filter((leaf) => scopes.includes(leaf.scope)).map((leaf) => leaf.id)

export const MENU_IDS_BY_SCOPE = {
  venue: idsInScope(MENU_SCOPE.VENUE),
  fleet: idsInScope(MENU_SCOPE.FLEET),
  root: idsInScope(MENU_SCOPE.ROOT),
}