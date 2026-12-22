import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Chip, FormControl, MenuItem, Select, Stack, Typography } from '@mui/material'
import { getConfig } from '../api/device'
import {
  forgetAccountVenues, getMyRoleBindings, getVenue, listOperators, listVenues, setActiveTenant, setAccountVenues,
} from '../api/cloud'
import { fleetVenueGated } from '../auth/rolePermissions'
import { getSupportSession, subscribeSupportSession } from '../api/cloud/supportSession'
import { TOKEN_REFRESHED } from '../auth/tokenRefreshed'
import { isCloudDeployment } from '../config/runtime'
import { hasUnsavedChanges, mayLeavePage } from './unsavedChanges'
import {
  accountName, accountsOf, addRecent, belongsTo, customersFrom, openVenues, pickCustomer, pickVenue, recentChoices,
} from './scopeAccess'

const VenueContext = createContext(null)

const TENANT_WIDE = new Set([
  'bandit-cloud-admin',
  'bandit-account-owner',
  'bandit-fleet-admin',
  'bandit-billing-admin',
  'bandit-developer',
])

// Kept per person, because a front desk tablet is shared.
const venueKey = (username) => `bandit.venue.${username || 'staff'}`
const customerKey = (username) => `bandit.customer.${username || 'staff'}`
const recentKey = (username) => `bandit.recentScopes.${username || 'staff'}`

function readStored(key) {
  try {
    return window.localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function writeStored(key, value) {
  try {
    if (value) window.localStorage.setItem(key, value)
    else window.localStorage.removeItem(key)
  } catch {
    // Remembering the choice is a convenience.
  }
}

function readRecent(username) {
  try {
    return JSON.parse(readStored(recentKey(username)) || '[]')
  } catch {
    return []
  }
}

function deviceVenueId(config) {
  return config?.venueId || config?.venue?.venueId || config?.device?.venueId || null
}

const START = {
  ready: false,
  customers: [],
  customer: null,
  /** The operator accounts behind them, and the one that is open. It follows from the venue. */
  accounts: [],
  operatorId: '',
  homeOperatorId: '',
  venues: [],
  venueId: '',
  locked: false,
  venueError: '',
  customerError: '',
  /** The person works on the customer as a whole and may not list venues. */
  customerOnly: false,
}

/**
 * FR-SW-UI-014: the open customer and venue. They change together: the next customer's venues are read
 * first, and only then do the request header, the customer, and the venue move in one step. A page is never
 * shown with one customer and another customer's venue.
 */
export function VenueProvider({ children, username, groups = [], deviceOnline = false }) {
  const [scope, setScope] = useState(START)
  const [switching, setSwitching] = useState(false)
  const latest = useRef(START)
  const attempt = useRef(0)

  const cloud = isCloudDeployment()
  const cloudAdmin = groups.includes('bandit-cloud-admin')
  const tenantWide = groups.some((group) => TENANT_WIDE.has(group))
  const deferDefaultVenue = fleetVenueGated(groups)

  const commit = useCallback((next) => {
    latest.current = next
    setScope(next)
  }, [])

  const remember = useCallback((customerId, venueId) => {
    writeStored(venueKey(username), venueId)
    if (!customerId) return
    writeStored(customerKey(username), customerId)
    if (venueId) writeStored(recentKey(username), JSON.stringify(addRecent(readRecent(username), { customerId, venueId })))
  }, [username])

  /** Reads the customers the caller can open. They are asked for outside any operator account. */
  const readCustomers = useCallback(async () => {
    // G-157: a Support Agent holds no customer of their own. While their access is in use, the one
    // customer it names is open, and its requests carry the access instead of a tenant header.
    const support = getSupportSession()
    if (support?.kind === 'support') {
      const name = support.customerName || support.operatorId
      return {
        accounts: [{ operatorId: support.operatorId, name }],
        customers: [{ customerId: `account:${support.operatorId}`, name, operatorId: support.operatorId, venues: [] }],
        homeOperatorId: support.operatorId,
        customerError: '',
      }
    }
    const [mine, listed] = await Promise.all([
      getMyRoleBindings({ tenant: null }),
      cloudAdmin ? listOperators({ tenant: null }) : null,
    ])
    const accounts = (cloudAdmin ? listed : mine).data?.operators || []
    return {
      accounts,
      customers: customersFrom(accounts, { admin: cloudAdmin }),
      homeOperatorId: mine.data?.homeOperatorId || '',
      customerError: (cloudAdmin ? listed.error : mine.error) || '',
    }
  }, [cloudAdmin])

  const loadDevice = useCallback(async () => {
    const id = ++attempt.current
    commit({ ...latest.current, ready: false })
    const listed = await listVenues()
    const config = deviceOnline ? await getConfig() : null
    if (id !== attempt.current) return
    const venues = openVenues(listed.data?.venues)
    const machineVenue = venues.find((venue) => venue.venueId === deviceVenueId(config?.data))
    const venue = machineVenue || pickVenue(venues, { stored: readStored(venueKey(username)), defer: deferDefaultVenue })
    if (venue) writeStored(venueKey(username), venue.venueId)
    commit({
      ...START,
      ready: true,
      venues,
      venueId: venue?.venueId || '',
      locked: Boolean(machineVenue) || (venues.length <= 1 && (!tenantWide || !deferDefaultVenue)),
      venueError: listed.error || '',
    })
  }, [commit, deferDefaultVenue, deviceOnline, tenantWide, username])

  /** Opens a customer and venue. Returns an error message, or an empty string when it is open. */
  const openScope = useCallback(async ({ customerId = '', venueId = '', reread = false } = {}) => {
    const id = ++attempt.current
    const before = latest.current
    const first = !before.ready
    if (!first && !reread) setSwitching(true)
    try {
      const unknown = customerId && !before.customers.some((row) => row.customerId === customerId)
      const access = first || reread || unknown ? await readCustomers() : before
      if (id !== attempt.current) return ''
      // A failed re-read keeps the list that is already on screen.
      const usable = access.customerError && before.customers.length ? { ...before, customerError: access.customerError } : access
      const customer = pickCustomer(usable.customers, {
        requested: customerId, stored: readStored(customerKey(username)), home: usable.homeOperatorId,
      })
      if (customerId && !first && !reread && customer?.customerId !== customerId) {
        return usable.customerError || 'That customer is not open.'
      }
      const headerFor = (operatorId) => (operatorId && operatorId !== usable.homeOperatorId ? operatorId : null)
      // Most customers have every venue in one account. Each account is read on its own.
      const reads = await Promise.all(accountsOf(customer).map(async (operatorId) => {
        const listed = await listVenues({ tenant: headerFor(operatorId) })
        // A role that may not list venues still has the ones it is assigned to. That is not a failure.
        const notAllowed = listed.code === 'ROLE_REQUIRED'
        const rows = notAllowed ? (customer?.venues || []).filter((row) => row.operatorId === operatorId) : listed.data?.venues
        return {
          operatorId,
          notAllowed,
          error: notAllowed ? '' : listed.error || '',
          venues: openVenues(rows).filter((row) => belongsTo(customer, row)).map((row) => ({ ...row, operatorId })),
        }
      }))
      if (id !== attempt.current) return ''
      const venueError = reads.find((read) => read.error)?.error || ''
      if (venueError && !first) {
        if (reread) commit({ ...before, ...usable, customer: before.customer, venueError })
        return `${customer?.name || 'That customer'} could not be opened. ${venueError}`
      }
      const venues = reads.flatMap((read) => read.venues)
      const venue = pickVenue(venues, { requested: venueId, stored: readStored(venueKey(username)), defer: deferDefaultVenue && venues.length > 1 })
      const operatorId = venue?.operatorId || customer?.operatorId || reads[0].operatorId
      setActiveTenant(headerFor(operatorId))
      for (const read of reads) setAccountVenues(headerFor(read.operatorId), read.venues.map((row) => row.venueId))
      remember(customer?.customerId, venue?.venueId)
      commit({
        ready: true,
        customers: usable.customers,
        customer,
        accounts: usable.accounts,
        operatorId,
        homeOperatorId: usable.homeOperatorId,
        customerError: usable.customerError,
        venues,
        venueId: venue?.venueId || '',
        locked: venues.length <= 1,
        venueError,
        customerOnly: reads.every((read) => read.notAllowed) && venues.length === 0,
      })
      return ''
    } finally {
      if (id === attempt.current) setSwitching(false)
    }
  }, [commit, deferDefaultVenue, readCustomers, remember, username])

  useEffect(() => {
    if (cloud) openScope({ reread: latest.current.ready })
    else loadDevice()
    return () => { attempt.current += 1 }
  }, [cloud, loadDevice, openScope])

  // G-157: starting or ending support access changes which customer is open.
  useEffect(() => {
    if (!cloud) return undefined
    let kind = getSupportSession()?.kind || ''
    let grant = getSupportSession()?.grantId || ''
    return subscribeSupportSession((session) => {
      const nextKind = session?.kind || ''
      const nextGrant = session?.grantId || ''
      if (nextKind === kind && nextGrant === grant) return
      const touchesSupport = nextKind === 'support' || kind === 'support'
      kind = nextKind
      grant = nextGrant
      if (touchesSupport) openScope({ reread: true })
    })
  }, [cloud, openScope])

  useEffect(() => {
    if (!cloud) return undefined
    const clear = () => {
      setActiveTenant(null)
      forgetAccountVenues()
    }
    clear()
    return clear
  }, [cloud, username])

  const setVenueId = useCallback((nextId) => {
    const current = latest.current
    if (current.locked) return
    const pick = current.venues.find((venue) => venue.venueId === nextId)
    if (!pick || (nextId !== current.venueId && !mayLeavePage())) return
    remember(current.customer?.customerId, pick.venueId)
    const operatorId = pick.operatorId || current.operatorId
    // Two venues of one customer can be in different accounts, so the request header moves with the venue.
    if (cloud) setActiveTenant(operatorId !== current.homeOperatorId ? operatorId : null)
    commit({ ...current, operatorId, venueId: pick.venueId })
  }, [cloud, commit, remember])

  /** Opens a venue, of this customer or another. */
  const switchTo = useCallback(async ({ customerId, venueId = '' }) => {
    if (!customerId || customerId === latest.current.customer?.customerId) {
      if (!venueId || latest.current.venues.some((venue) => venue.venueId === venueId)) {
        if (venueId) setVenueId(venueId)
        return ''
      }
    }
    if (!mayLeavePage()) return ''
    return openScope({ customerId, venueId })
  }, [openScope, setVenueId])

  /** Reads the lists again after a record was added or closed. What is open stays open while it can. */
  const refresh = useCallback(() => (cloud || latest.current.customer
    ? openScope({ customerId: latest.current.customer?.customerId, venueId: latest.current.venueId, reread: true })
    : loadDevice()), [cloud, loadDevice, openScope])

  // A new sign-in token can carry other roles, so what the person may open is read again with it. A page with
  // unsaved changes is left alone; the cloud still refuses anything they may no longer do.
  useEffect(() => {
    if (!cloud) return undefined
    const reread = () => { if (latest.current.ready && !hasUnsavedChanges()) refresh() }
    window.addEventListener(TOKEN_REFRESHED, reread)
    return () => window.removeEventListener(TOKEN_REFRESHED, reread)
  }, [cloud, refresh])

  const venue = scope.venues.find((item) => item.venueId === scope.venueId) || null
  const recent = useMemo(
    () => recentChoices(readRecent(username), scope.customers, { customerId: scope.customer?.customerId, venueId: scope.venueId }),
    [scope, username],
  )
  const account = useMemo(() => {
    const row = scope.accounts.find((item) => item.operatorId === scope.operatorId)
    return row ? { ...row, name: accountName(row) } : null
  }, [scope.accounts, scope.operatorId])
  const value = useMemo(() => ({
    ...scope,
    /** The operator account of the open venue, under the name of the customer it belongs to. */
    account,
    venue,
    venueId: venue?.venueId || '',
    empty: scope.ready && !scope.venueError && !scope.customerOnly && scope.venues.length === 0,
    recent,
    canManageCustomers: cloudAdmin,
    switching,
    setVenueId,
    switchTo,
    refresh,
  }), [account, cloudAdmin, recent, refresh, scope, setVenueId, switchTo, switching, venue])

  return <VenueContext.Provider value={value}>{children}</VenueContext.Provider>
}

export function useVenue() {
  return useContext(VenueContext)
}

/** Keeps menu filtering in sync with the selected venue (Fleet Administrator gating + UI-022 profile). */
export function VenueScopeSync({ onVenueId, onPolicyProfile, onMachineCount, onRide, onReady }) {
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const ready = Boolean(venueCtx?.ready)
  useEffect(() => {
    onVenueId?.(venueId)
    onPolicyProfile?.(venueCtx?.venue?.policyProfile || 'booking')
    onReady?.(ready)
  }, [onVenueId, onPolicyProfile, onReady, ready, venueCtx?.venue?.policyProfile, venueId])
  useEffect(() => {
    if (!onMachineCount) return undefined
    if (!venueId) {
      onMachineCount(null)
      onRide?.(false)
      return undefined
    }
    let cancelled = false
    getVenue(venueId).then((result) => {
      if (cancelled) return
      const machines = result?.data?.venue?.machines
      onMachineCount(Array.isArray(machines) ? machines.length : null)
      onRide?.(Array.isArray(machines) && machines.some((machine) => machine.policyProfile === 'theme_park'))
    }).catch(() => {
      if (!cancelled) onMachineCount(null)
    })
    return () => {
      cancelled = true
    }
    // The list is a new one after a save, so a machine that became a ride is noticed.
  }, [onMachineCount, onRide, venueId, venueCtx?.venues])
  return null
}

export function SidebarVenuePrompt() {
  const venueCtx = useVenue()
  if (!venueCtx?.ready || venueCtx.venueId || venueCtx.venues.length === 0) return null
  return (
    <Alert severity="info" sx={{ mx: 1, mt: 1, mb: 0.5 }} data-testid="sidebar-venue-prompt">
      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>This venue</Typography>
      Choose a venue to open its screens.
    </Alert>
  )
}

/** How a venue runs, in words. Shown where a venue is chosen or set up. */
export const PROFILE_LABEL = {
  booking: 'Booking',
  theme_park: 'Theme Park',
  training: 'Training',
  home: 'Home',
}

export function venuePlace(venue) {
  if (venue?.formattedAddress) return venue.formattedAddress
  if (venue?.city && venue?.region) return `${venue.city}, ${venue.region}`
  return venue?.city || ''
}

/** The venue list in the side menu, for a Fleet Administrator who has not chosen a venue yet. */
export function HeaderVenueSelect({ forceVisible = false }) {
  const venueCtx = useVenue()
  if (!venueCtx) return null
  if (!forceVisible && (venueCtx.locked || venueCtx.venues.length < 2)) return null
  if (forceVisible && venueCtx.venues.length < 1) return null
  const selected = venueCtx.venues.find((venue) => venue.venueId === venueCtx.venueId)
  return (
    <FormControl
      size="small"
      sx={{ minWidth: { xs: 0, sm: 220 }, maxWidth: '100%', flex: '0 1 auto' }}
      title={selected?.name || venueCtx.venueId || 'Venue'}
    >
      <Select
        value={venueCtx.venueId}
        onChange={(event) => venueCtx.setVenueId(event.target.value)}
        data-testid="header-venue"
        inputProps={{ 'aria-label': 'Venue' }}
        renderValue={() => selected?.name || venueCtx.venueId || 'Venue'}
        MenuProps={{ PaperProps: { sx: { maxWidth: 'calc(100vw - 16px)' } } }}
        sx={{
          color: 'inherit',
          minHeight: 44,
          fontSize: '0.95rem',
          '.MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.4)' },
          '.MuiSelect-select': { py: 1, pr: 4 },
        }}
      >
        {venueCtx.venues.map((venue) => {
          const place = venuePlace(venue)
          const profile = PROFILE_LABEL[venue.policyProfile] || ''
          return (
            <MenuItem key={venue.venueId} value={venue.venueId} data-testid={`header-venue-${venue.venueId}`}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0, width: '100%' }}>
                <Stack sx={{ minWidth: 0, flex: 1 }}>
                  <Typography variant="body2" noWrap>{venue.name || venue.venueId}</Typography>
                  {place ? (
                    <Typography variant="caption" color="text.secondary" noWrap>{place}</Typography>
                  ) : null}
                </Stack>
                {profile ? <Chip size="small" label={profile} sx={{ flexShrink: 0 }} /> : null}
              </Stack>
            </MenuItem>
          )
        })}
      </Select>
    </FormControl>
  )
}
