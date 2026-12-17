import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { Stack, Typography } from '@mui/material'
import { getOperatorMe } from '../api/cloud'
import { selectorMode } from './scopeAccess'
import ScopeSelector from './ScopeSelector'
import { useVenue } from './VenueContext'

const ChromeContext = createContext({
  adminCenter: false,
  operator: null,
  onOpenAccounts: null,
})

export function useConsoleChrome() {
  return useContext(ChromeContext)
}

/** Names the open customer for every page. It sits inside VenueProvider, which decides which one that is. */
export function ConsoleChrome({ adminCenter = false, onOpenAccounts = null, children }) {
  const scope = useVenue()
  const [own, setOwn] = useState(null)
  const account = scope?.account || null
  const ready = Boolean(scope?.ready)

  // A local console, or a cloud that cannot list customers, still names the caller's own.
  useEffect(() => {
    if (!ready || account) return undefined
    let cancelled = false
    getOperatorMe().then((result) => {
      const next = result.data?.operator || result.data || null
      if (!cancelled && next && (next.operatorId || next.name)) setOwn(next)
    })
    return () => { cancelled = true }
  }, [account, ready])

  const operator = account || own
  const value = useMemo(
    () => ({ adminCenter, operator, onOpenAccounts }),
    [adminCenter, operator, onOpenAccounts],
  )

  return <ChromeContext.Provider value={value}>{children}</ChromeContext.Provider>
}

/** Roles that work on a customer as a whole. They see its name, and no venue. */
const CUSTOMER_ONLY = ['bandit-billing-admin', 'bandit-technician', 'bandit-developer']
const VENUE_ROLES = ['bandit-cloud-admin', 'bandit-fleet-admin', 'bandit-account-owner', 'bandit-venue-admin', 'bandit-front-desk', 'bandit-operator', 'bandit-instructor']

function worksAtVenues(groups) {
  return groups.some((group) => VENUE_ROLES.includes(group)) || !groups.some((group) => CUSTOMER_ONLY.includes(group))
}

function FixedName({ testId, text, title = text, dim = false }) {
  return (
    <Typography
      data-testid={testId}
      title={title}
      noWrap
      sx={{ fontSize: '0.9rem', fontWeight: dim ? 600 : 700, opacity: dim ? 0.85 : 1, minWidth: 0, maxWidth: 200, flexShrink: 1 }}
    >
      {text}
    </Typography>
  )
}

/**
 * FR-SW-UI-014: the open customer and venue. What can be chosen follows what the person can open:
 * one customer and one venue are plain text, several venues make the venue a choice, and several
 * customers make customer and venue one choice.
 */
export function HeaderScopeControl({ staffGroups = [] }) {
  const { operator, onOpenAccounts } = useConsoleChrome()
  const scope = useVenue()
  if (!scope) return null
  const cloudAdmin = staffGroups.includes('bandit-cloud-admin')
  const showVenue = worksAtVenues(staffGroups)
  const mode = selectorMode({ customers: scope.customers, venues: scope.venues, showVenue })
  const customerName = scope.customer?.name || operator?.name || ''
  const venueName = showVenue ? scope.venue?.name || scope.venueId : ''
  // A failed list is said out loud, and the panel holds the retry.
  const failed = Boolean((showVenue && scope.venueError) || (cloudAdmin && scope.customerError))
  const interactive = mode !== 'fixed' || failed

  return (
    <Stack
      direction="row"
      spacing={0.75}
      alignItems="center"
      data-testid="header-scope-bar"
      sx={{ minWidth: 0, width: '100%', minHeight: 44 }}
    >
      {!scope.ready ? (
        <Typography variant="body2" sx={{ opacity: 0.8 }} data-testid="header-scope-loading">Opening your venue…</Typography>
      ) : (
        <>
          {customerName && (!interactive || mode === 'venue') ? (
            <>
              <FixedName testId="header-customer" text={customerName} title={`Customer: ${customerName}`} dim={showVenue} />
              {showVenue ? <Typography component="span" aria-hidden sx={{ opacity: 0.6, flexShrink: 0 }}>›</Typography> : null}
            </>
          ) : null}
          {interactive ? (
            <ScopeSelector
              scope={scope}
              customerName={mode === 'venue' ? '' : customerName}
              venueName={venueName}
              showVenue={showVenue}
              chooseCustomer={mode === 'customer' || Boolean(cloudAdmin && scope.customerError)}
              onManage={cloudAdmin ? onOpenAccounts : null}
            />
          ) : null}
          {!interactive && showVenue ? (
            <FixedName testId="header-venue-static" text={venueName || 'No venue'} title={`Venue: ${venueName || 'none'}`} />
          ) : null}
        </>
      )}
    </Stack>
  )
}
