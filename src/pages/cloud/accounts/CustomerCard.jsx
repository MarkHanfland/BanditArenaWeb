import React, { useEffect, useState } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Divider, Stack, Typography } from '@mui/material'
import ExpandMore from '@mui/icons-material/ExpandMore'
import { getDeactivationImpact } from '../../../api/cloud'
import { PROFILE_LABEL } from '../../../session/VenueContext'
import { completionLabel } from '../accessReview'
import { UNASSIGNED, isOpen } from './accountsDirectory'

const BUTTON = { minHeight: 44 }

/** One venue: its name and details on the left, its buttons beside or under them. Nothing scrolls sideways. */
function VenueRow({ venue, children }) {
  const detail = [
    PROFILE_LABEL[venue.policyProfile],
    venue.formattedAddress,
    venue.operatedBy ? `Operated by ${venue.operatedBy}` : '',
  ].filter(Boolean).join(' · ')
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      alignItems={{ xs: 'stretch', sm: 'center' }}
      justifyContent="space-between"
      spacing={0.5}
      sx={{ py: 0.75 }}
      data-testid={`accounts-venue-${venue.venueId}`}
    >
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{venue.name || venue.venueId}</Typography>
          {isOpen(venue) ? null : <Chip size="small" label="Deactivated" />}
        </Stack>
        {detail ? <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{detail}</Typography> : null}
      </Box>
      <Stack direction="row" useFlexGap flexWrap="wrap" sx={{ flexShrink: 0 }}>{children}</Stack>
    </Stack>
  )
}

function Section({ title, action = null, children }) {
  return (
    <Box sx={{ pt: 1.5 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>{title}</Typography>
        {action}
      </Stack>
      {children}
    </Box>
  )
}

function StatusButton({ open, id, onDeactivate, onReactivate, disabled = false }) {
  return open ? (
    <Button color="error" disabled={disabled} onClick={onDeactivate} data-testid={`accounts-deactivate-${id}`} sx={BUTTON}>Deactivate</Button>
  ) : (
    <Button disabled={disabled} onClick={onReactivate} data-testid={`accounts-reactivate-${id}`} sx={BUTTON}>Reactivate</Button>
  )
}

function staffText(people) {
  if (people === null) return 'Counting staff…'
  if (people === undefined) return 'The staff count could not be loaded'
  if (people === 0) return 'Nobody has a role here yet'
  return `${people} ${people === 1 ? 'person has' : 'people have'} a role here`
}

function StaffLine({ operatorId, customerId, review }) {
  const [people, setPeople] = useState(null)
  useEffect(() => {
    if (!operatorId) return undefined
    let cancelled = false
    getDeactivationImpact('operators', operatorId, { tenant: null }).then((result) => {
      if (!cancelled) setPeople(result.data?.impact?.staff)
    })
    return () => { cancelled = true }
  }, [operatorId])
  return (
    <Typography variant="body2" color="text.secondary">
      {staffText(operatorId ? people : 0)}
      {review ? <span data-testid={`accounts-review-${customerId}`}>{` · Access review: ${completionLabel(review)}`}</span> : null}
    </Typography>
  )
}

/** FR-SW-UI-022: a customer, with its details, venues, and staff when it is opened. */
export default function CustomerCard({ customer, review, expanded, own, onToggle, onOpen, onOpenStaff, onEdit, onAddVenue, onDeactivate, onReactivate, onImpersonate }) {
  const open = isOpen(customer)
  const id = customer.customerId
  const unassigned = id === UNASSIGNED
  const venueSummary = customer.venuesUnavailable
    ? 'Venues could not be loaded'
    : `${customer.openVenues} open venue${customer.openVenues === 1 ? '' : 's'}`
  const target = { kind: 'customers', id, name: customer.name }
  return (
    <Accordion
      expanded={expanded}
      onChange={onToggle}
      disableGutters
      variant="outlined"
      slotProps={{ transition: { unmountOnExit: true } }}
      data-testid={`accounts-customer-${id}`}
    >
      <AccordionSummary expandIcon={<ExpandMore />} data-testid={`accounts-toggle-${id}`}>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
            <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{customer.name}</Typography>
            {open ? null : <Chip size="small" label="Deactivated" />}
          </Stack>
          <Typography variant="body2" color="text.secondary">{venueSummary}</Typography>
          {customer.matchedVenues ? (
            <Typography variant="body2">Matches venue: {customer.matchedVenues.join(', ')}</Typography>
          ) : null}
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0 }}>
        {unassigned ? (
          <Typography variant="body2" color="text.secondary">Edit a venue to choose the customer that owns it.</Typography>
        ) : (
          <>
            <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1}>
              <Button variant="outlined" disabled={!open} onClick={() => onOpen(id)} data-testid={`accounts-open-${id}`} sx={BUTTON}>Open in Console</Button>
              <Button disabled={customer.unknown} onClick={() => onEdit('customer', customer)} data-testid={`accounts-edit-${id}`} sx={BUTTON}>Edit</Button>
              {onImpersonate && !own ? (
                <Button disabled={!open || !customer.account} onClick={() => onImpersonate(customer)} data-testid={`accounts-impersonate-${id}`} sx={BUTTON}>
                  Act as administrator
                </Button>
              ) : null}
              <StatusButton open={open} id={id} disabled={own && open} onDeactivate={() => onDeactivate(target)} onReactivate={() => onReactivate(target)} />
            </Stack>
            {customer.billingEmail ? <Typography variant="body2" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>Billing: {customer.billingEmail}</Typography> : null}
            {customer.notes ? <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{customer.notes}</Typography> : null}
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>
              Customer ID: {id}{own ? ' · You are signed in under this customer, so it cannot be deactivated here.' : ''}
            </Typography>
            {open ? null : <Alert severity="info" sx={{ mt: 1 }}>Reactivate this customer to change its venues.</Alert>}
          </>
        )}

        <Section
          title="Venues"
          action={unassigned ? null : <Button disabled={!open} onClick={() => onAddVenue(customer)} data-testid={`accounts-add-venue-${id}`} sx={BUTTON}>Add venue</Button>}
        >
          {customer.venuesUnavailable ? <Alert severity="warning">The venues of this customer could not be loaded.</Alert> : null}
          {!customer.venuesUnavailable && !customer.venues.length ? <Typography variant="body2" color="text.secondary">No venues yet.</Typography> : null}
          {customer.venues.map((venue, index) => {
            const record = { kind: 'venues', id: venue.venueId, name: venue.name || venue.venueId, tenant: venue.operatorId }
            const usable = open && venue.accountOpen
            return (
              <React.Fragment key={venue.venueId}>
                {index ? <Divider /> : null}
                <VenueRow venue={venue}>
                  {isOpen(venue) ? <Button disabled={!usable} onClick={() => onOpen(id, venue.venueId)} data-testid={`accounts-open-${venue.venueId}`} sx={BUTTON}>Open in Console</Button> : null}
                  <Button disabled={!usable} onClick={() => onEdit('venue', venue, customer)} data-testid={`accounts-edit-${venue.venueId}`} sx={BUTTON}>Edit</Button>
                  <StatusButton open={isOpen(venue)} id={venue.venueId} disabled={!usable} onDeactivate={() => onDeactivate(record)} onReactivate={() => onReactivate(record)} />
                </VenueRow>
              </React.Fragment>
            )
          })}
        </Section>

        {unassigned ? null : (
          <Section
            title="Staff"
            action={<Button disabled={!open || (!customer.account && !customer.venues.length)} onClick={() => onOpenStaff(customer)} data-testid={`accounts-staff-${id}`} sx={BUTTON}>Manage staff</Button>}
          >
            <StaffLine operatorId={customer.account?.operatorId} customerId={id} review={review} />
          </Section>
        )}
      </AccordionDetails>
    </Accordion>
  )
}
