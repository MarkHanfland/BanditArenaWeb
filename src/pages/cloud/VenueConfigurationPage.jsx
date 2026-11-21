import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { listVenues, patchVenue } from '../../api/cloud'
import { useVenue } from '../../session/VenueContext'

const RULES = [
  ['pay_in_full', 'Pay in full'],
  ['deposit', 'Deposit'],
  ['card_on_file', 'Card on file'],
]

function formFromVenue(venue) {
  return {
    collectionRule: ['pay_in_full', 'deposit', 'card_on_file'].includes(venue?.collectionRule)
      ? venue.collectionRule
      : 'pay_in_full',
    depositAmount: venue?.depositAmount != null ? String(venue.depositAmount) : '',
    depositPercent: venue?.depositPercent != null ? String(venue.depositPercent) : '',
    sessionPrice: venue?.sessionPrice != null ? String(venue.sessionPrice) : '',
    playerCommerce: venue?.playerCommerce !== false,
  }
}

export default function VenueConfigurationPage() {
  const venueCtx = useVenue()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [venues, setVenues] = useState([])
  const [venueId, setVenueId] = useState(venueCtx?.venueId || '')
  const [form, setForm] = useState(() => formFromVenue(null))
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const result = await listVenues()
    if (result.error) {
      setError(result.error)
      setLoading(false)
      return
    }
    const next = result.data?.venues || []
    setVenues(next)
    setError('')
    setLoading(false)
  }, [])

  useEffect(() => {
    if (venueCtx && venueCtx.ready === false) return
    load()
  }, [load, venueCtx])

  useEffect(() => {
    if (!venues.length) return
    const preferred = venues.some((item) => item.venueId === venueCtx?.venueId)
      ? venueCtx.venueId
      : venues[0].venueId
    setVenueId((current) => (venues.some((item) => item.venueId === current) ? current : preferred))
  }, [venues, venueCtx?.venueId])

  useEffect(() => {
    setForm(formFromVenue(venues.find((item) => item.venueId === venueId)))
  }, [venueId, venues])

  const save = async () => {
    if (!venueId) return
    setSaving(true)
    setMessage('')
    const result = await patchVenue(venueId, {
      collectionRule: form.collectionRule,
      depositAmount: form.depositAmount === '' ? 0 : Number(form.depositAmount),
      depositPercent: form.depositPercent === '' ? 0 : Number(form.depositPercent),
      sessionPrice: form.sessionPrice === '' ? 0 : Number(form.sessionPrice),
      playerCommerce: form.playerCommerce,
    })
    setSaving(false)
    if (result.error) {
      setMessage(result.error)
      return
    }
    setMessage('Venue configuration saved.')
    await load()
  }

  const venue = venues.find((item) => item.venueId === venueId)

  return (
    <PageScaffold
      title="Venue Configuration"
      category="Operations"
      description="How this venue charges for a booking. The price and who pays are stored here. Card charges are not collected yet."
    >
      {loading && <CircularProgress size={24} />}
      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity="info" sx={{ mb: 2 }} data-testid="venue-configuration-message">{message}</Alert>}
      {!loading && !error && (
        <Stack spacing={2} data-testid="venue-configuration" sx={{ maxWidth: 480 }}>
          <TextField
            select
            label="Venue"
            value={venueId}
            onChange={(event) => setVenueId(event.target.value)}
            inputProps={{ 'data-testid': 'venue-configuration-venue' }}
          >
            {venues.map((item) => (
              <MenuItem key={item.venueId} value={item.venueId}>{item.name || item.venueId}</MenuItem>
            ))}
          </TextField>
          {venue ? <Typography variant="body2" color="text.secondary">{venue.name || venue.venueId}</Typography> : null}
          <TextField
            select
            label="Collection rule"
            value={form.collectionRule}
            onChange={(event) => setForm((current) => ({ ...current, collectionRule: event.target.value }))}
            inputProps={{ 'data-testid': 'venue-configuration-rule' }}
          >
            {RULES.map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
          <TextField
            label="Session price per 30 minutes"
            value={form.sessionPrice}
            onChange={(event) => setForm((current) => ({ ...current, sessionPrice: event.target.value }))}
            inputProps={{ 'data-testid': 'venue-configuration-price' }}
          />
          <TextField
            label="Deposit amount"
            value={form.depositAmount}
            onChange={(event) => setForm((current) => ({ ...current, depositAmount: event.target.value }))}
            inputProps={{ 'data-testid': 'venue-configuration-deposit' }}
          />
          <TextField
            label="Deposit percent"
            value={form.depositPercent}
            onChange={(event) => setForm((current) => ({ ...current, depositPercent: event.target.value }))}
            inputProps={{ 'data-testid': 'venue-configuration-percent' }}
          />
          <FormControlLabel
            control={(
              <Checkbox
                checked={form.playerCommerce}
                onChange={(event) => setForm((current) => ({ ...current, playerCommerce: event.target.checked }))}
                inputProps={{ 'data-testid': 'venue-configuration-commerce' }}
              />
            )}
            label="Player commerce"
          />
          <Button variant="contained" onClick={save} disabled={saving || !venueId} data-testid="venue-configuration-save">
            Save
          </Button>
        </Stack>
      )}
    </PageScaffold>
  )
}
