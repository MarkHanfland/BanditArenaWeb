import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Divider,
  FormControlLabel,
  InputAdornment,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { getPublicEnrollment, listVenues, patchVenue, setPublicEnrollment } from '../../api/cloud'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import { useVenue } from '../../session/VenueContext'
import {
  HOLD_SECONDS, SAFETY_STOP_RESET_RULES, safetyFormFromVenue, safetyPatch, speedInMph, speedProblem,
} from './venueSafety'
import {
  PLAYER_CANCEL_RULES, cancellationFormFromVenue, cancellationPatch, hoursProblem, lateCostText,
} from './venueCancellation'

const RULES = [
  {
    value: 'pay_in_full',
    label: 'Pay in full',
    description: 'Charge the full booking price when the reservation is made.',
  },
  {
    value: 'deposit',
    label: 'Deposit',
    description: 'Collect a deposit now; the remaining balance is due later.',
  },
  {
    value: 'card_on_file',
    label: 'Card on file',
    description: 'Save a card at booking and charge the price at check-in.',
  },
]

const VENUE_MODES = [
  {
    value: 'booking',
    label: 'Booking',
    description: 'Players schedule reservations for the machines.',
  },
  {
    value: 'theme_park',
    label: 'Theme Park',
    description: 'Players wait in a queue for available machines.',
  },
  {
    value: 'training',
    label: 'Training',
    description: 'Players are placed in training cohorts that are assigned machines.',
  },
  {
    value: 'home',
    label: 'Individual',
    description: 'Adhoc player sessions with no reservations.',
  },
]

const INCREMENT_CHOICES = [15, 20, 30, 45, 60, 90, 120]

const LIBRARY_PRICING_MODES = [
  {
    value: 'flat_slot',
    label: 'Flat slot',
    description: 'The booking charge is the venue price for the time slot. Changing title does not change the charge.',
  },
  {
    value: 'per_title',
    label: 'Per title',
    description: 'Each title has its own media price. A higher-priced title needs an accepted price adjustment.',
  },
]

function moneyString(value) {
  if (value === '' || value == null) return ''
  const amount = Number(value)
  if (!Number.isFinite(amount)) return ''
  return amount.toFixed(2)
}

function parseMoneyInput(raw) {
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '')
  if (cleaned === '' || cleaned === '.') return ''
  const amount = Number(cleaned)
  return Number.isFinite(amount) ? amount : ''
}

function formFromVenue(venue) {
  const profile = ['booking', 'theme_park', 'training', 'home'].includes(venue?.policyProfile)
    ? venue.policyProfile
    : (venue?.siteKind === 'home' ? 'home' : 'booking')
  const increment = Number(venue?.bookingIncrementMinutes)
  return {
    policyProfile: profile,
    bookingIncrementMinutes: Number.isInteger(increment) && increment >= 5 && increment <= 120 ? increment : 30,
    cycleLengthMinutes: venue?.cycleLengthMinutes != null ? String(venue.cycleLengthMinutes) : '8',
    turnoverBufferMinutes: profile === 'theme_park'
      ? String(Math.max(1, Math.round((Number(venue?.turnoverTargetSeconds) || 120) / 60)))
      : String(venue?.turnoverMinutes ?? 5),
    boardingTimeoutSeconds: venue?.boardingTimeoutSeconds != null ? String(venue.boardingTimeoutSeconds) : '60',
    maxAdhocGroupSize: venue?.maxAdhocGroupSize != null ? String(venue.maxAdhocGroupSize) : '6',
    collectionRule: ['pay_in_full', 'deposit', 'card_on_file'].includes(venue?.collectionRule)
      ? venue.collectionRule
      : 'pay_in_full',
    depositAmount: moneyString(venue?.depositAmount ?? ''),
    sessionPrice: moneyString(venue?.sessionPrice ?? ''),
    playerCommerce: venue?.playerCommerce !== false,
    mediaLibraryPricingMode: venue?.mediaLibraryPricingMode === 'per_title' ? 'per_title' : 'flat_slot',
    ...safetyFormFromVenue(venue),
    ...cancellationFormFromVenue(venue),
  }
}

function DollarField({ label, value, onChange, testId, helperText }) {
  return (
    <TextField
      label={label}
      value={value}
      onChange={(event) => onChange(parseMoneyInput(event.target.value))}
      onBlur={() => {
        if (value === '') return
        onChange(moneyString(value))
      }}
      helperText={helperText}
      InputProps={{
        startAdornment: <InputAdornment position="start">$</InputAdornment>,
        inputProps: { inputMode: 'decimal', 'data-testid': testId },
      }}
    />
  )
}

export default function VenueConfigurationPage() {
  const venueCtx = useVenue()
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saveFailed, setSaveFailed] = useState(false)
  const [publicEnrollment, setPublicEnrollmentOpen] = useState(true)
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
    if (!caps.cloudAdmin) return undefined
    let cancelled = false
    getPublicEnrollment().then((result) => {
      if (!cancelled && typeof result.data?.publicEnrollment === 'boolean') {
        setPublicEnrollmentOpen(result.data.publicEnrollment)
      }
    })
    return () => { cancelled = true }
  }, [caps.cloudAdmin])

  async function changePublicEnrollment(enabled) {
    const result = await setPublicEnrollment(enabled)
    if (result.error) {
      setError(result.error)
      return
    }
    setPublicEnrollmentOpen(result.data?.publicEnrollment === true)
    setMessage(result.data?.publicEnrollment ? 'Public enrollment is open.' : 'Public enrollment is closed.')
  }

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

  const selectedRule = useMemo(
    () => RULES.find((rule) => rule.value === form.collectionRule) || RULES[0],
    [form.collectionRule],
  )
  const selectedMode = useMemo(
    () => VENUE_MODES.find((mode) => mode.value === form.policyProfile) || VENUE_MODES[0],
    [form.policyProfile],
  )
  const selectedPricing = useMemo(
    () => LIBRARY_PRICING_MODES.find((mode) => mode.value === form.mediaLibraryPricingMode) || LIBRARY_PRICING_MODES[0],
    [form.mediaLibraryPricingMode],
  )

  // A Theme Park venue queues its riders and a home has no bookings, so neither has a cancellation policy.
  const takesBookings = form.policyProfile === 'booking' || form.policyProfile === 'training'

  const save = async () => {
    if (!venueId) return
    setSaving(true)
    setMessage('')
    const venue = venues.find((item) => item.venueId === venueId)
    const payload = {
      policyProfile: form.policyProfile,
      bookingIncrementMinutes: Number(form.bookingIncrementMinutes) || 30,
      collectionRule: form.collectionRule,
      depositAmount: form.depositAmount === '' ? 0 : Number(form.depositAmount),
      sessionPrice: form.sessionPrice === '' ? 0 : Number(form.sessionPrice),
      playerCommerce: form.playerCommerce,
      mediaLibraryPricingMode: form.mediaLibraryPricingMode,
      ...safetyPatch(form, venue),
      ...(takesBookings ? cancellationPatch(form, venue) : {}),
    }
    if (form.policyProfile === 'home' && venue?.siteKind !== 'home') {
      payload.siteKind = 'home'
    }
    if (form.policyProfile !== 'home' && venue?.siteKind === 'home') {
      payload.siteKind = 'commercial'
    }
    if (form.policyProfile === 'theme_park') {
      payload.cycleLengthMinutes = Number(form.cycleLengthMinutes) || 8
      payload.turnoverTargetSeconds = (Number(form.turnoverBufferMinutes) || 2) * 60
      payload.boardingTimeoutSeconds = Number(form.boardingTimeoutSeconds) || 60
      payload.maxAdhocGroupSize = Number(form.maxAdhocGroupSize) || 6
    }
    if (form.policyProfile === 'booking' || form.policyProfile === 'training') {
      payload.turnoverMinutes = Number(form.turnoverBufferMinutes)
    }
    const result = await patchVenue(venueId, payload)
    setSaving(false)
    setSaveFailed(Boolean(result.error))
    if (result.error) {
      setMessage(result.error?.message || result.error?.error || result.error)
      return
    }
    setMessage('Venue configuration saved. Switch venues or reload the console so navigation picks up the new mode.')
    await load()
  }

  const venue = venues.find((item) => item.venueId === venueId)
  // All modes stay selectable so a Cloud Admin can retarget a test venue.
  // Saving a non-home mode flips siteKind to commercial (see save handler).
  const modeOptions = VENUE_MODES
  const incrementChoices = INCREMENT_CHOICES.includes(form.bookingIncrementMinutes)
    ? INCREMENT_CHOICES
    : [...INCREMENT_CHOICES, form.bookingIncrementMinutes].sort((a, b) => a - b)

  const individualMode = form.policyProfile === 'home'
  const homeMode = individualMode || venue?.siteKind === 'home'
  const speedError = speedProblem(form.maxPlayerSpeedMps)
  const cancelRule = PLAYER_CANCEL_RULES.find((rule) => rule.value === form.playerCancelUntil)
  const individualHoursError = hoursProblem(form.individualHoldHours)
  const groupHoursError = hoursProblem(form.groupAcceptHours)
  const cancellationError = takesBookings && Boolean(individualHoursError || groupHoursError)
  const resetRule = SAFETY_STOP_RESET_RULES.find((rule) => rule.value === form.safetyStopReset)

  return (
    <PageScaffold
      title="Venue Settings"
      category="Operations"
      description={individualMode
        ? 'Solo mode, day-pass status, and household venue settings.'
        : 'Venue mode, booking increment, and how this venue charges for a booking. Card charges are not collected yet.'}
    >
      {loading && <CircularProgress size={24} />}
      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity={saveFailed ? 'error' : 'info'} sx={{ mb: 2 }} data-testid="venue-configuration-message">{message}</Alert>}
      {!loading && !error && (
        <Stack spacing={2} data-testid="venue-configuration" sx={{ maxWidth: 520 }}>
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
          {venue ? (
            <Typography variant="body2" color="text.secondary">
              {venue.name || venue.venueId}
              {venue.siteKind ? ` · site kind ${venue.siteKind}` : ''}
            </Typography>
          ) : null}

          {caps.cloudAdmin && (
            <>
              <Divider />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Player enrollment</Typography>
              <FormControlLabel
                control={(
                  <Switch
                    checked={publicEnrollment}
                    onChange={(event) => changePublicEnrollment(event.target.checked)}
                    inputProps={{ 'data-testid': 'public-enrollment' }}
                  />
                )}
                label="Public player enrollment"
              />
              <Typography className="description-panel" data-testid="public-enrollment-help">
                When this is on, a new player can create an account. It applies to every Bandit venue, not only to this one.
              </Typography>
            </>
          )}

          {homeMode ? (
            <>
              <Divider />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Solo mode & day pass</Typography>
              <Typography className="description-panel" data-testid="venue-configuration-home-help">
                Solo mode is available only on a home site when the model safety case is approved.
                Offline starts use a same-day signed day pass (valid until local midnight).
              </Typography>
            </>
          ) : null}

          <Divider />
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Venue mode</Typography>
          <Typography className="description-panel">
            Sets the player workflows this venue uses
          </Typography>
          <TextField
            select
            label="Venue mode"
            value={form.policyProfile}
            onChange={(event) => {
              const policyProfile = event.target.value
              setForm((current) => ({
                ...current,
                policyProfile,
                turnoverBufferMinutes: policyProfile === 'theme_park' ? '2' : '5',
              }))
            }}
            inputProps={{ 'data-testid': 'venue-configuration-mode' }}
          >
            {modeOptions.map((mode) => (
              <MenuItem key={mode.value} value={mode.value}>{mode.label}</MenuItem>
            ))}
          </TextField>
          <Typography className="description-panel" data-testid="venue-configuration-mode-help">
            {selectedMode.description}
          </Typography>

          {!individualMode ? (
            <>
              {form.policyProfile === 'theme_park' ? (
                <TextField
                  label="Fallback cycle length (minutes)"
                  type="number"
                  value={form.cycleLengthMinutes}
                  onChange={(event) => setForm((current) => ({ ...current, cycleLengthMinutes: event.target.value }))}
                  inputProps={{ min: 3, max: 10, 'data-testid': 'venue-configuration-cycle' }}
                  helperText="Used when the locked title has no theme-park target. A title target, such as 8 minutes, is the ride length."
                />
              ) : null}
              {form.policyProfile === 'theme_park' || form.policyProfile === 'booking' || form.policyProfile === 'training' ? (
                <TextField
                  label="Load / unload buffer (minutes)"
                  type="number"
                  value={form.turnoverBufferMinutes}
                  onChange={(event) => setForm((current) => ({ ...current, turnoverBufferMinutes: event.target.value }))}
                  inputProps={{
                    min: form.policyProfile === 'theme_park' ? 1 : 0,
                    max: form.policyProfile === 'theme_park' ? 3 : 30,
                    'data-testid': 'venue-configuration-turnover',
                  }}
                  helperText={form.policyProfile === 'theme_park'
                    ? 'Time between riders to unload and load the next party. 2 minutes is the theme-park example.'
                    : 'Time between sessions to unload and load the next player. 0–30 minutes.'}
                />
              ) : null}
              {form.policyProfile === 'theme_park' ? (
                <>
                  <TextField
                    label="Boarding call timeout (seconds)"
                    type="number"
                    value={form.boardingTimeoutSeconds}
                    onChange={(event) => setForm((current) => ({ ...current, boardingTimeoutSeconds: event.target.value }))}
                    inputProps={{ min: 30, max: 120, 'data-testid': 'venue-configuration-boarding' }}
                    helperText="After Call Group, Skip is offered when this countdown reaches zero. 30–120 seconds."
                  />
                  <TextField
                    label="Max party size"
                    type="number"
                    value={form.maxAdhocGroupSize}
                    onChange={(event) => setForm((current) => ({ ...current, maxAdhocGroupSize: event.target.value }))}
                    inputProps={{ min: 1, max: 20, 'data-testid': 'venue-configuration-party-cap' }}
                    helperText="Caps Add Party. Default 6. 1–20."
                  />
                </>
              ) : null}

              <Divider />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Booking</Typography>
              <TextField
                select
                label="Booking increment (minutes)"
                value={form.bookingIncrementMinutes}
                onChange={(event) => setForm((current) => ({
                  ...current,
                  bookingIncrementMinutes: Number(event.target.value),
                }))}
                inputProps={{ 'data-testid': 'venue-configuration-increment' }}
              >
                {incrementChoices.map((minutes) => (
                  <MenuItem key={minutes} value={minutes}>{minutes} minutes</MenuItem>
                ))}
              </TextField>
              <Typography className="description-panel">
                Reservation start times and lengths step by this increment. Price below is charged per increment.
              </Typography>

              <Divider />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Media library pricing</Typography>
              <TextField
                select
                label="Library pricing mode"
                value={form.mediaLibraryPricingMode}
                onChange={(event) => setForm((current) => ({
                  ...current,
                  mediaLibraryPricingMode: event.target.value,
                }))}
                inputProps={{ 'data-testid': 'venue-configuration-library-pricing' }}
              >
                {LIBRARY_PRICING_MODES.map((mode) => (
                  <MenuItem key={mode.value} value={mode.value}>{mode.label}</MenuItem>
                ))}
              </TextField>
              <Typography className="description-panel" data-testid="venue-configuration-library-pricing-help">
                {selectedPricing.description}
              </Typography>

              <Divider />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Booking charges</Typography>
              <TextField
                select
                label="Collection rule"
                value={form.collectionRule}
                onChange={(event) => setForm((current) => ({ ...current, collectionRule: event.target.value }))}
                inputProps={{ 'data-testid': 'venue-configuration-rule' }}
              >
                {RULES.map((rule) => (
                  <MenuItem key={rule.value} value={rule.value}>{rule.label}</MenuItem>
                ))}
              </TextField>
              <Box className="description-panel" data-testid="venue-configuration-rule-help">
                <Typography component="div" className="description-panel" sx={{ m: 0 }}>
                  <strong>{selectedRule.label}:</strong>
                  {' '}
                  {selectedRule.description}
                </Typography>
              </Box>
              <DollarField
                label={`Price per booking increment (${form.bookingIncrementMinutes} min)`}
                value={form.sessionPrice}
                onChange={(next) => setForm((current) => ({ ...current, sessionPrice: next }))}
                testId="venue-configuration-price"
                helperText={`Charged for each ${form.bookingIncrementMinutes}-minute booking increment`}
              />
              <DollarField
                label="Deposit amount"
                value={form.depositAmount}
                onChange={(next) => setForm((current) => ({ ...current, depositAmount: next }))}
                testId="venue-configuration-deposit"
                helperText="Collected at booking when the collection rule is Deposit. Under every rule it is also the cost of a late cancellation or a no-show."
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
              <Typography className="description-panel" data-testid="venue-configuration-commerce-help">
                When on, Bandit records and collects payment through checkout. When off, pricing is still tracked but payment is handled outside Bandit (for example a venue POS).
              </Typography>
            </>
          ) : null}

          {takesBookings ? (
            <>
              <Divider />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Cancellations</Typography>
              <TextField
                select
                label="Players can cancel"
                value={form.playerCancelUntil}
                onChange={(event) => setForm((current) => ({ ...current, playerCancelUntil: event.target.value }))}
                inputProps={{ 'data-testid': 'venue-configuration-cancel-until' }}
              >
                {PLAYER_CANCEL_RULES.map((rule) => (
                  <MenuItem key={rule.value} value={rule.value}>{rule.label}</MenuItem>
                ))}
              </TextField>
              <Typography className="description-panel" data-testid="venue-configuration-cancel-help">
                {cancelRule.description}
              </Typography>
              <TextField
                label="Late cancellation, individual (hours)"
                value={form.individualHoldHours}
                onChange={(event) => setForm((current) => ({ ...current, individualHoldHours: event.target.value }))}
                error={Boolean(individualHoursError)}
                helperText={individualHoursError || 'Cancelling within this many hours of the start is late.'}
                inputProps={{ inputMode: 'numeric', 'data-testid': 'venue-configuration-late-individual' }}
              />
              <TextField
                label="Late cancellation, group (hours)"
                value={form.groupAcceptHours}
                onChange={(event) => setForm((current) => ({ ...current, groupAcceptHours: event.target.value }))}
                error={Boolean(groupHoursError)}
                helperText={groupHoursError || 'The same for a group booking. Group invitations also hold machines for this long.'}
                inputProps={{ inputMode: 'numeric', 'data-testid': 'venue-configuration-late-group' }}
              />
              <Typography className="description-panel" data-testid="venue-configuration-late-cost">
                {lateCostText(form.depositAmount, form.collectionRule, form.playerCommerce)}
                {' '}
                Staff can cancel at any time. Changes apply at once, including to bookings already made.
              </Typography>
            </>
          ) : null}

          <Divider />
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Safety</Typography>
          <TextField
            select
            label="Who can reset a safety stop"
            value={form.safetyStopReset}
            onChange={(event) => setForm((current) => ({ ...current, safetyStopReset: event.target.value }))}
            inputProps={{ 'data-testid': 'venue-configuration-safety-reset' }}
          >
            {SAFETY_STOP_RESET_RULES.map((rule) => (
              <MenuItem key={rule.value} value={rule.value}>{rule.label}</MenuItem>
            ))}
          </TextField>
          <Typography className="description-panel" data-testid="venue-configuration-safety-reset-help">
            {resetRule.description}
          </Typography>
          {form.safetyStopReset === 'player_or_operator' ? (
            <TextField
              select
              label="Stand still for"
              value={form.safetyStopResetHoldSeconds}
              onChange={(event) => setForm((current) => ({
                ...current,
                safetyStopResetHoldSeconds: Number(event.target.value),
              }))}
              inputProps={{ 'data-testid': 'venue-configuration-safety-hold' }}
            >
              {HOLD_SECONDS.map((seconds) => (
                <MenuItem key={seconds} value={seconds}>{seconds} seconds</MenuItem>
              ))}
            </TextField>
          ) : null}
          <TextField
            label="Maximum player speed (m/s)"
            value={form.maxPlayerSpeedMps}
            onChange={(event) => setForm((current) => ({ ...current, maxPlayerSpeedMps: event.target.value }))}
            error={Boolean(speedError)}
            helperText={speedError || speedInMph(form.maxPlayerSpeedMps) || 'Blank means no venue limit.'}
            inputProps={{ inputMode: 'decimal', 'data-testid': 'venue-configuration-max-speed' }}
          />
          <Typography className="description-panel" data-testid="venue-configuration-safety-help">
            When the cameras lose sight of the Player, the tread stops and restarts by itself once they see the Player again. Changes apply from the next session. Machines do not enforce the maximum player speed yet.
          </Typography>

          <Button variant="contained" onClick={save} disabled={saving || !venueId || Boolean(speedError) || cancellationError} data-testid="venue-configuration-save">
            Save
          </Button>
        </Stack>
      )}
    </PageScaffold>
  )
}
