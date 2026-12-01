import { isCloudDeployment } from '../config/runtime.js'
import {
  MENU_GROUP,
  MENU_LEAF_CATALOG,
  MENU_IDS_BY_SCOPE,
  isVenueScopedMenuId,
} from '../nav/consoleMenu.js'

export const ROLE_OPERATOR = 'operator'
export const ROLE_TECHNICIAN = 'technician'
export const ROLE_VENUE_ADMIN = 'venue-admin'
export const ROLE_FLEET_ADMIN = 'fleet-admin'
export const ROLE_CLOUD_ADMIN = 'cloud-admin'
export const ROLE_DEVELOPER = 'developer'
export const ROLE_FRONT_DESK = 'front-desk'
export const ROLE_ACCOUNT_OWNER = 'account-owner'
export const ROLE_BILLING_ADMIN = 'billing-admin'
export const ROLE_ORG_ADMIN = 'org-admin'
export const ROLE_INSTRUCTOR = 'instructor'
export const ROLE_SUPPORT = 'support'
/** Cloud user with no staff group: no cloud menus (fail closed). */
export const ROLE_NONE = 'none'

const DEVICE_MENU_IDS = []

const VENUE_MENU = [...MENU_IDS_BY_SCOPE.venue]
const ROOT_ORG = [...MENU_IDS_BY_SCOPE.root]
const FLEET_MENU = [...MENU_IDS_BY_SCOPE.fleet]

const VENUE_CLOUD = VENUE_MENU
const CLOUD_ADMIN_CLOUD = [...VENUE_CLOUD, ...ROOT_ORG.filter((id) => id !== 'onboarding')]
const FLEET_ADMIN_CLOUD = [
  ...FLEET_MENU,
  'billing',
  'usage',
  'service-logs',
  'venue-hours',
]
const TECHNICIAN_CLOUD = ['support', 'diagnostics']
const DEVELOPER_CLOUD = ['reservations', 'users', 'staff', 'sessions', 'usage']
const ACCOUNT_OWNER_CLOUD = [...VENUE_CLOUD, 'onboarding', 'billing', 'usage', 'audit']
const BILLING_ADMIN_CLOUD = ['billing']
const FRONT_DESK_CLOUD = ['venue', 'reservations', 'users', 'incidents']
const ORG_ADMIN_CLOUD = ['organizations']
const INSTRUCTOR_CLOUD = ['cohorts']
const SUPPORT_CLOUD = []

export const ROLE_PERMISSIONS = {
  [ROLE_OPERATOR]: ['venue'],
  [ROLE_TECHNICIAN]: [...TECHNICIAN_CLOUD],
  [ROLE_VENUE_ADMIN]: [...VENUE_CLOUD],
  [ROLE_FLEET_ADMIN]: [...FLEET_ADMIN_CLOUD],
  [ROLE_CLOUD_ADMIN]: [...CLOUD_ADMIN_CLOUD],
  [ROLE_DEVELOPER]: DEVELOPER_CLOUD,
  [ROLE_ACCOUNT_OWNER]: ACCOUNT_OWNER_CLOUD,
  [ROLE_BILLING_ADMIN]: BILLING_ADMIN_CLOUD,
  [ROLE_FRONT_DESK]: FRONT_DESK_CLOUD,
  [ROLE_ORG_ADMIN]: ORG_ADMIN_CLOUD,
  [ROLE_INSTRUCTOR]: INSTRUCTOR_CLOUD,
  [ROLE_SUPPORT]: SUPPORT_CLOUD,
  [ROLE_NONE]: [],
}

const GROUP_ROLE = {
  'bandit-cloud-admin': ROLE_CLOUD_ADMIN,
  'bandit-fleet-admin': ROLE_FLEET_ADMIN,
  'bandit-venue-admin': ROLE_VENUE_ADMIN,
  'bandit-account-owner': ROLE_ACCOUNT_OWNER,
  'bandit-billing-admin': ROLE_BILLING_ADMIN,
  'bandit-front-desk': ROLE_FRONT_DESK,
  'bandit-technician': ROLE_TECHNICIAN,
  'bandit-developer': ROLE_DEVELOPER,
  'bandit-operator': ROLE_OPERATOR,
  'bandit-org-admin': ROLE_ORG_ADMIN,
  'bandit-instructor': ROLE_INSTRUCTOR,
  'bandit-support': ROLE_SUPPORT,
}

const ALWAYS_VENUE_UNLOCK_GROUPS = new Set([
  'bandit-cloud-admin',
  'bandit-venue-admin',
  'bandit-account-owner',
  'bandit-front-desk',
  'bandit-operator',
])

export function fleetVenueGated(groups = []) {
  if (!groups.includes('bandit-fleet-admin')) return false
  return !groups.some((g) => ALWAYS_VENUE_UNLOCK_GROUPS.has(g))
}

export function extractGroupsFromUser(user) {
  if (Array.isArray(user?.groups)) {
    return user.groups.filter(Boolean)
  }

  const payload = user?.signInUserSession?.idToken?.payload
  const groups = payload?.['cognito:groups']
  if (Array.isArray(groups)) {
    return groups.filter(Boolean)
  }
  if (typeof groups === 'string' && groups.length > 0) {
    return [groups]
  }

  return []
}

const ROLE_ORDER = [
  ROLE_CLOUD_ADMIN, ROLE_FLEET_ADMIN, ROLE_ACCOUNT_OWNER, ROLE_VENUE_ADMIN, ROLE_BILLING_ADMIN,
  ROLE_FRONT_DESK, ROLE_INSTRUCTOR, ROLE_TECHNICIAN, ROLE_DEVELOPER, ROLE_ORG_ADMIN,
  ROLE_SUPPORT, ROLE_OPERATOR,
]

export function userRoles(user) {
  const roles = new Set(extractGroupsFromUser(user).map((g) => GROUP_ROLE[g]).filter(Boolean))
  return ROLE_ORDER.filter((r) => roles.has(r))
}

export function deriveUserRole(user) {
  const roles = userRoles(user)
  if (roles.length) return roles[0]
  return isCloudDeployment() ? ROLE_NONE : ROLE_OPERATOR
}

const ROLE_LANDING = {
  [ROLE_OPERATOR]: 'venue',
  [ROLE_VENUE_ADMIN]: 'venue',
  [ROLE_CLOUD_ADMIN]: 'accounts',
  [ROLE_FRONT_DESK]: 'reservations',
  [ROLE_ACCOUNT_OWNER]: 'onboarding',
  [ROLE_BILLING_ADMIN]: 'billing',
  [ROLE_FLEET_ADMIN]: 'fleet',
  [ROLE_TECHNICIAN]: 'support',
}

export function landingMenuId(user, options = {}) {
  const allowed = getAllowedMenuIds(user, options)
  const leaves = new Map(MENU_LEAF_CATALOG.map((leaf) => [leaf.id, leaf]))
  const usable = (id) => allowed.includes(id) && leaves.get(id)?.implemented !== false
  if (deriveUserRole(user) === ROLE_ACCOUNT_OWNER && usable('onboarding')) {
    if (options.onboardingComplete === true && usable('reservations')) return 'reservations'
    return 'onboarding'
  }
  const wanted = ROLE_LANDING[deriveUserRole(user)]
  if (wanted && usable(wanted)) return wanted
  return MENU_LEAF_CATALOG.find((leaf) => usable(leaf.id))?.id || null
}

export function getAllowedMenuIds(user, options = {}) {
  const groups = extractGroupsFromUser(user)
  const roles = userRoles(user)
  const effective = roles.length ? roles : [deriveUserRole(user)]
  const union = [...new Set(effective.flatMap((r) => ROLE_PERMISSIONS[r] || []))]
  return applyVenueScopeGate(union, groups, options.venueId)
}

function applyVenueScopeGate(menuIds, groups, venueId) {
  if (!fleetVenueGated(groups) || venueId) return menuIds
  return menuIds.filter((id) => !isVenueScopedMenuId(id))
}

export function canOperateDevice(user) {
  const allowed = new Set(getAllowedMenuIds(user))
  return DEVICE_MENU_IDS.some((id) => allowed.has(id))
}

export function filterMenuGroups(menuGroups, user, options = {}) {
  const groups = extractGroupsFromUser(user)
  const allowedIds = new Set(getAllowedMenuIds(user, { venueId: options.venueId }))
  const gated = fleetVenueGated(groups) && !options.venueId
  return menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => allowedIds.has(item.id)),
    }))
    .filter((group) => group.items.length > 0 && !(gated && group.id === MENU_GROUP.VENUE))
}

export function cloudCapabilities(user) {
  const groups = extractGroupsFromUser(user)
  const has = (g) => groups.includes(g)
  const cloudAdmin = has('bandit-cloud-admin')
  const fleetAdmin = has('bandit-fleet-admin')
  const accountOwner = cloudAdmin || has('bandit-account-owner')
  return {
    cloudAdmin,
    fleetAdmin,
    accountOwner,
    billingAdmin: accountOwner || has('bandit-billing-admin'),
    venueAdmin: accountOwner || has('bandit-venue-admin'),
    frontDesk: accountOwner || has('bandit-venue-admin') || has('bandit-front-desk'),
    technician: fleetAdmin || has('bandit-technician'),
  }
}