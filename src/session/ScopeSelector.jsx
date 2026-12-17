import React, { useMemo, useState } from 'react'
import {
  Alert, Box, Button, Chip, CircularProgress, Collapse, Divider, IconButton, InputBase, List, ListItemButton, ListSubheader, Popover, Stack, Typography,
} from '@mui/material'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import ExpandLess from '@mui/icons-material/ExpandLess'
import ExpandMore from '@mui/icons-material/ExpandMore'
import { searchScopes, searchVenues } from './scopeAccess'
import { PROFILE_LABEL, venuePlace } from './VenueContext'

/** A list this short is read faster than it is searched. */
const SEARCH_FROM = 8
/** Rows drawn at once. The rest are a search away. */
const SHOWN = 50

const NAME_SX = { maxWidth: 200, minWidth: 0, fontSize: '0.95rem' }

function venueCount(count) {
  return `${count} venue${count === 1 ? '' : 's'}`
}

function VenueRow({ venue, customer = '', selected, onChoose, testId, indent = false }) {
  const detail = customer || venuePlace(venue)
  const profile = PROFILE_LABEL[venue.policyProfile] || ''
  return (
    <ListItemButton
      selected={selected}
      aria-current={selected || undefined}
      onClick={onChoose}
      data-testid={testId}
      sx={{ minHeight: 44, py: 0.5, pl: indent ? 3 : 1.5, pr: 1.5, gap: 1 }}
    >
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: selected ? 700 : 500 }}>{venue.name}</Typography>
        {detail ? <Typography variant="caption" color="text.secondary" noWrap component="div">{detail}</Typography> : null}
      </Box>
      {profile ? <Chip size="small" label={profile} sx={{ flexShrink: 0 }} /> : null}
    </ListItemButton>
  )
}

/**
 * The one control that opens another customer or venue. With `chooseCustomer` the panel lists customers,
 * each with its venues. Without it, the panel lists the venues of the only customer.
 */
export default function ScopeSelector({ scope, customerName, venueName, showVenue, chooseCustomer, onManage }) {
  const [anchor, setAnchor] = useState(null)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(null)
  const [error, setError] = useState('')

  const currentId = scope.customer?.customerId || ''
  const searching = Boolean(query.trim())
  const customers = useMemo(() => searchScopes(scope.customers, query), [query, scope.customers])
  const venues = useMemo(() => searchVenues(scope.venues, query), [query, scope.venues])
  const total = chooseCustomer
    ? scope.customers.reduce((sum, customer) => sum + 1 + (showVenue ? customer.venues.length : 0), 0)
    : scope.venues.length
  const matches = chooseCustomer ? customers : venues
  const openId = expanded === null ? currentId : expanded
  const recent = chooseCustomer && showVenue && !searching ? scope.recent : []
  const listError = (chooseCustomer && scope.customerError) || scope.venueError

  const close = () => {
    setAnchor(null)
    setQuery('')
    setExpanded(null)
    setError('')
  }

  const choose = async (customerId, venueId = '') => {
    setError('')
    if (customerId === currentId && (!venueId || venueId === scope.venueId)) {
      close()
      return
    }
    const failed = await scope.switchTo({ customerId, venueId })
    if (failed) setError(failed)
    else close()
  }

  const chooseFirst = (event) => {
    if (event.key !== 'Enter' || !matches.length || !searching) return
    event.preventDefault()
    if (!chooseCustomer) choose(currentId, venues[0].venueId)
    else choose(customers[0].customerId, customers[0].venueMatch && showVenue ? customers[0].venues[0].venueId : '')
  }

  const venueText = venueName || (scope.venueError ? 'Venues unavailable' : scope.venues.length ? 'Choose a venue' : 'No venues')
  const fullName = [customerName, showVenue ? venueText : ''].filter(Boolean).join(' › ')

  return (
    <>
      <Button
        variant="outlined"
        color="inherit"
        data-testid="header-scope"
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
        aria-label={`${chooseCustomer ? 'Change customer or venue' : 'Change venue'}. Open now: ${fullName}`}
        title={fullName}
        disabled={scope.switching}
        onClick={(event) => setAnchor(event.currentTarget)}
        endIcon={scope.switching ? <CircularProgress size={16} color="inherit" /> : <KeyboardArrowDownIcon />}
        sx={{ minHeight: 44, minWidth: 0, px: 1.5, textTransform: 'none', borderColor: 'rgba(255,255,255,0.45)', flexShrink: 1 }}
      >
        {customerName ? (
          <Typography component="span" noWrap data-testid="header-customer" sx={{ ...NAME_SX, fontWeight: 600 }}>{customerName}</Typography>
        ) : null}
        {customerName && showVenue ? <Typography component="span" aria-hidden sx={{ mx: 0.75, opacity: 0.6, flexShrink: 0 }}>›</Typography> : null}
        {showVenue ? (
          <Typography component="span" noWrap data-testid="header-venue-name" sx={{ ...NAME_SX, fontWeight: 700 }}>{venueText}</Typography>
        ) : null}
      </Button>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        marginThreshold={8}
        slotProps={{ paper: { role: 'dialog', 'aria-label': chooseCustomer ? 'Choose a customer and venue' : 'Choose a venue', sx: { width: 420, maxWidth: 'calc(100vw - 16px)', mt: 0.5 } } }}
      >
        <Stack sx={{ p: 1 }} spacing={1} data-testid="header-scope-panel">
          {total >= SEARCH_FROM ? (
            <InputBase
              autoFocus
              placeholder={chooseCustomer ? 'Search customers and venues' : 'Search venues'}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={chooseFirst}
              inputProps={{ 'data-testid': 'header-scope-search', 'aria-label': chooseCustomer ? 'Search customers and venues' : 'Search venues' }}
              sx={{ px: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 1, fontSize: '1rem', minHeight: 44 }}
            />
          ) : null}
          {error ? <Alert severity="error" data-testid="header-scope-error">{error}</Alert> : null}
          {listError ? (
            <Alert
              severity="warning"
              data-testid="header-scope-unavailable"
              action={<Button color="inherit" size="small" onClick={() => scope.refresh()}>Try again</Button>}
            >
              The {chooseCustomer && scope.customerError ? 'customer' : 'venue'} list could not be loaded.
            </Alert>
          ) : null}
          <List dense disablePadding sx={{ maxHeight: 'min(420px, 60vh)', overflow: 'auto' }}>
            {recent.length ? (
              <>
                <ListSubheader disableSticky sx={{ lineHeight: 2.2, px: 1.5 }}>Recent</ListSubheader>
                {recent.map(({ customer, venue }) => (
                  <VenueRow
                    key={`${customer.customerId}:${venue.venueId}`}
                    venue={venue}
                    customer={customer.name}
                    onChoose={() => choose(customer.customerId, venue.venueId)}
                    testId={`scope-recent-${venue.venueId}`}
                  />
                ))}
                <ListSubheader disableSticky sx={{ lineHeight: 2.2, px: 1.5 }}>All customers</ListSubheader>
              </>
            ) : null}
            {chooseCustomer ? customers.slice(0, SHOWN).map((customer) => {
              const selected = customer.customerId === currentId
              const shown = showVenue && customer.venues.length > 0 && (customer.venueMatch || openId === customer.customerId)
              return (
                <Box key={customer.customerId} component="li" sx={{ listStyle: 'none' }}>
                  <Stack direction="row" alignItems="center">
                    <ListItemButton
                      component="div"
                      role="button"
                      selected={selected}
                      onClick={() => choose(customer.customerId)}
                      data-testid={`scope-customer-${customer.customerId}`}
                      sx={{ minHeight: 44, py: 0.5, px: 1.5, minWidth: 0 }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>{customer.name}</Typography>
                        {showVenue ? (
                          <Typography variant="caption" color="text.secondary" noWrap component="div">
                            {venueCount(customer.venueMatch ? scope.customers.find((row) => row.customerId === customer.customerId).venues.length : customer.venues.length)}
                          </Typography>
                        ) : null}
                      </Box>
                    </ListItemButton>
                    {showVenue && customer.venues.length > 0 && !customer.venueMatch ? (
                      <IconButton
                        aria-label={`${shown ? 'Hide' : 'Show'} venues of ${customer.name}`}
                        aria-expanded={shown}
                        onClick={() => setExpanded(shown ? '' : customer.customerId)}
                        data-testid={`scope-expand-${customer.customerId}`}
                        sx={{ width: 44, height: 44, flexShrink: 0 }}
                      >
                        {shown ? <ExpandLess /> : <ExpandMore />}
                      </IconButton>
                    ) : null}
                  </Stack>
                  <Collapse in={shown} unmountOnExit>
                    {customer.venues.slice(0, SHOWN).map((venue) => (
                      <VenueRow
                        key={venue.venueId}
                        venue={venue}
                        indent
                        selected={selected && venue.venueId === scope.venueId}
                        onChoose={() => choose(customer.customerId, venue.venueId)}
                        testId={`scope-venue-${venue.venueId}`}
                      />
                    ))}
                  </Collapse>
                </Box>
              )
            }) : venues.slice(0, SHOWN).map((venue) => (
              <VenueRow
                key={venue.venueId}
                venue={venue}
                selected={venue.venueId === scope.venueId}
                onChoose={() => choose(currentId, venue.venueId)}
                testId={`scope-venue-${venue.venueId}`}
              />
            ))}
          </List>
          {matches.length > SHOWN ? (
            <Typography variant="caption" color="text.secondary" sx={{ px: 1.5 }}>
              Showing {SHOWN} of {matches.length}. Search to find the others.
            </Typography>
          ) : null}
          {!matches.length && !listError ? (
            <Typography variant="body2" color="text.secondary" sx={{ px: 1.5, py: 1 }}>{searching ? 'Nothing matches.' : 'Nothing to choose.'}</Typography>
          ) : null}
          {onManage ? <Divider /> : null}
          {onManage ? (
            <Button
              data-testid="header-customers-manage"
              onClick={() => { close(); onManage() }}
              sx={{ justifyContent: 'flex-start', textTransform: 'none', minHeight: 44 }}
            >
              Manage customers and venues
            </Button>
          ) : null}
        </Stack>
      </Popover>
    </>
  )
}
