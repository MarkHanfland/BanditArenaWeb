import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Box, Button, Chip, CircularProgress, MenuItem, Tab, Tabs, TextField, Typography } from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { getVenue, listVenueMediaLibrary, patchVenue } from '../../api/cloud'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import { setUnsavedChanges } from '../../session/unsavedChanges'
import { useVenue } from '../../session/VenueContext'
import HoursSection from './settings/HoursSection'
import ScheduleSection from './settings/ScheduleSection'
import TypeSection from './settings/TypeSection'
import { Choice, HoursInput, MoneyInput, NumberInput, OnOff, Section, SpeedInput } from './settings/parts'
import { refusalText } from './settings/settingsErrors'
import {
  DEFAULT_RIDE_SECONDS, TYPES, isSectionDirty, profileOf, rideMachines, secondsAsClock, sectionPatch, sectionProblems,
  sectionsFor, settingsForm, withoutSection,
} from './settings/venueSettingsForm'
import { HOLD_SECONDS, SAFETY_STOP_RESET_RULES } from './venueSafety'
import { GROUP_TRANSPORTS } from './settings/venueSettingsForm'
import { PLAYER_CANCEL_RULES, lateCostText } from './venueCancellation'

const COLLECTION_RULES = [
  { value: 'pay_in_full', label: 'Full price at booking', description: 'The Player pays the whole price when they book.' },
  { value: 'deposit', label: 'Deposit at booking', description: 'The Player pays the deposit when they book and the rest later.' },
  { value: 'card_on_file', label: 'Save a card, charge at check-in', description: 'The Player gives a card when they book and pays at check-in.' },
]

const PRICING_MODES = [
  { value: 'flat_slot', label: 'The same for every title', description: 'The price depends only on the length of the booking.' },
  { value: 'per_title', label: 'Set for each title', description: 'Each title has its own price in Experience Library.' },
]

const PASS_TYPES = [
  { value: 'rotating', label: 'Code that changes every minute', description: 'Shown on the phone. A screenshot soon stops working.' },
  { value: 'booking_token', label: 'One code for each booking', description: 'Can be printed or saved. It works once, from just before the start until the booking ends.' },
]

const INCREMENTS = [15, 20, 30, 45, 60, 90, 120]

const openMenu = (id) => window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: id }))

/** FR-SW-UI-022: the settings of the venue in the header, one short section at a time. */
export default function VenueConfigurationPage() {
  const venueCtx = useVenue()
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  // A Fleet Administrator reads the settings and cannot change them.
  const canEdit = caps.venueAdmin
  const venueId = venueCtx?.venueId || ''
  const [venue, setVenue] = useState(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState({})
  const [section, setSection] = useState('type')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [titles, setTitles] = useState([])

  const load = useCallback(async () => {
    if (!venueId) return
    setError('')
    const result = await getVenue(venueId)
    if (result.error) setError(result.error)
    else setVenue(result.data?.venue || null)
  }, [venueId])

  useEffect(() => { load() }, [load])

  const profile = profileOf(venue)
  const rides = rideMachines(venue).length
  const hasRide = Boolean(venue) && (profile === 'theme_park' || rides > 0)
  useEffect(() => {
    if (!hasRide) return undefined
    let cancelled = false
    listVenueMediaLibrary(venueId).then((result) => {
      if (!cancelled) setTitles(result.data?.titles || [])
    })
    return () => { cancelled = true }
  }, [hasRide, venueId])

  const form = useMemo(() => ({ ...settingsForm(venue), ...draft }), [draft, venue])
  const sections = sectionsFor(profile, { rides })
  const open = sections.some((item) => item.id === section) ? section : 'type'
  const isOpenWork = useCallback((id) => Boolean(venue) && (
    isSectionDirty(id, form, venue) || Object.keys(sectionProblems(id, form, venue)).length > 0
  ), [form, venue])
  const anyUnsaved = sections.some((item) => isOpenWork(item.id))

  useEffect(() => {
    setUnsavedChanges(anyUnsaved)
    return () => setUnsavedChanges(false)
  }, [anyUnsaved])

  const set = (change) => {
    setMessage(null)
    setDraft((current) => ({ ...current, ...change }))
  }

  const problems = venue ? sectionProblems(open, form, venue) : {}
  const keepMachines = (stored) => setVenue((current) => ({ ...current, ...stored, machines: stored.machines || current.machines }))

  const save = async () => {
    setBusy(true)
    setMessage(null)
    const result = await patchVenue(venueId, sectionPatch(open, form, venue), { quiet: true })
    setBusy(false)
    if (result.error) {
      setMessage({ severity: 'error', text: refusalText(result) })
      return
    }
    keepMachines(result.data.venue)
    setDraft((current) => withoutSection(current, open))
    setMessage({ severity: 'success', text: `${sections.find((item) => item.id === open).label} saved.` })
    // The other screens read the venue from the header's list.
    venueCtx?.refresh?.()
  }

  const footer = canEdit ? {
    dirty: venue ? isSectionDirty(open, form, venue) : false,
    blocked: Object.keys(problems).length > 0,
    busy,
    onSave: save,
    onDiscard: () => {
      setMessage(null)
      setDraft((current) => withoutSection(current, open))
    },
  } : null
  const off = !canEdit
  const ride = titles.find((item) => item.mediaId === venue?.lockedMediaId)
  const titleSeconds = Number(ride?.themeParkSeconds) || DEFAULT_RIDE_SECONDS

  return (
    <PageScaffold title="Venue Settings" description="These settings are for the venue in the top bar. Each section saves on its own.">
      {!venue && !error && venueId ? <CircularProgress size={24} aria-label="Loading venue settings" /> : null}
      {error ? (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>
      ) : null}
      {venue ? (
        <Box data-testid="venue-configuration">
          {off ? (
            <Alert severity="info" sx={{ mb: 2 }} data-testid="venue-configuration-read-only">
              You can read these settings. A Venue Administrator or Account Owner changes them.
            </Alert>
          ) : null}
          <Tabs
            value={open}
            onChange={(_event, next) => {
              setMessage(null)
              setSection(next)
            }}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            aria-label="Settings sections"
            sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
          >
            {sections.map((item) => (
              <Tab
                key={item.id}
                value={item.id}
                id={`settings-tab-${item.id}`}
                aria-controls="settings-panel"
                data-testid={`settings-tab-${item.id}`}
                label={isOpenWork(item.id)
                  ? <span>{item.label} <Box component="span" sx={{ color: 'warning.main' }}>• not saved</Box></span>
                  : item.label}
                sx={{ textTransform: 'none', minHeight: 48 }}
              />
            ))}
          </Tabs>
          {message ? (
            <Alert severity={message.severity} onClose={() => setMessage(null)} sx={{ mb: 2, maxWidth: 560 }} data-testid="venue-configuration-message">
              {message.text}
            </Alert>
          ) : null}
          <Box role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${open}`}>
            {open === 'type' ? (
              <TypeSection
                venue={venue}
                canEdit={canEdit}
                cloudAdmin={caps.cloudAdmin}
                onChanged={(stored, cancelled) => {
                  keepMachines(stored)
                  setDraft({})
                  setMessage({
                    severity: 'success',
                    text: `This venue is now ${TYPES[profileOf(stored)].label}.${cancelled ? ` ${cancelled} booking${cancelled === 1 ? ' was' : 's were'} cancelled and refunded.` : ''} Check its other settings.`,
                  })
                  venueCtx?.refresh?.()
                }}
              />
            ) : null}

            {open === 'hours' ? <HoursSection form={form} set={set} problems={problems} save={footer} canEdit={canEdit} /> : null}

            {open === 'booking' ? (
              <Section title={profile === 'training' ? 'Sessions' : 'Booking and prices'} save={footer}>
                {profile === 'booking' ? (
                  <>
                    <OnOff
                      label="Players can book online"
                      checked={form.published}
                      disabled={off}
                      onChange={(published) => set({ published })}
                      testId="venue-configuration-published"
                      help="When this is off, Players do not find this venue in the portal. Staff can still book for them."
                    />
                    <TextField
                      select
                      label="Booking length steps"
                      value={form.bookingIncrementMinutes}
                      disabled={off}
                      onChange={(event) => set({ bookingIncrementMinutes: Number(event.target.value) })}
                      helperText="Start times and lengths go up in this step, and the price is for one step."
                      inputProps={{ 'data-testid': 'venue-configuration-increment' }}
                    >
                      {[...new Set([...INCREMENTS, form.bookingIncrementMinutes])].sort((a, b) => a - b).map((minutes) => (
                        <MenuItem key={minutes} value={minutes}>{minutes} minutes</MenuItem>
                      ))}
                    </TextField>
                  </>
                ) : null}
                <NumberInput
                  name="turnoverMinutes"
                  label="Time between sessions"
                  value={form.turnoverMinutes}
                  disabled={off}
                  onChange={(turnoverMinutes) => set({ turnoverMinutes })}
                  error={problems.turnoverMinutes}
                  help="Kept free on the machine so one person can get off and the next can get on."
                  testId="venue-configuration-turnover"
                />
                <Choice
                  label="Session pass"
                  options={PASS_TYPES}
                  value={form.passType}
                  disabled={off}
                  onChange={(passType) => set({ passType })}
                  testId="venue-configuration-pass-type"
                />
                {profile === 'booking' ? (
                  <>
                    <MoneyInput
                      label={`Price for each ${form.bookingIncrementMinutes} minutes`}
                      value={form.sessionPrice}
                      disabled={off}
                      onChange={(sessionPrice) => set({ sessionPrice })}
                      error={problems.sessionPrice}
                      help="Blank means no price is set."
                      testId="venue-configuration-price"
                    />
                    <Choice label="Prices are" options={PRICING_MODES} value={form.mediaLibraryPricingMode} disabled={off} onChange={(mediaLibraryPricingMode) => set({ mediaLibraryPricingMode })} testId="venue-configuration-library-pricing" />
                    <OnOff
                      label="Take payment in Bandit"
                      checked={form.playerCommerce}
                      disabled={off}
                      onChange={(playerCommerce) => set({ playerCommerce })}
                      testId="venue-configuration-commerce"
                      help={form.playerCommerce
                        ? 'Players pay in the portal. Card charges are not collected yet.'
                        : 'Bandit shows the price, and the venue takes the payment itself.'}
                    />
                    {form.playerCommerce ? (
                      <Choice label="Players pay" options={COLLECTION_RULES} value={form.collectionRule} disabled={off} onChange={(collectionRule) => set({ collectionRule })} testId="venue-configuration-rule" />
                    ) : null}
                    <MoneyInput
                      label="Deposit"
                      value={form.depositAmount}
                      disabled={off}
                      onChange={(depositAmount) => set({ depositAmount })}
                      error={problems.depositAmount}
                      help="Also what a late cancellation or a no-show costs, whichever way Players pay."
                      testId="venue-configuration-deposit"
                    />
                  </>
                ) : null}
              </Section>
            ) : null}

            {open === 'cancellations' ? (
              <Section title="Cancellations" intro="Changes apply at once, also to bookings already made. Staff can cancel at any time." save={footer}>
                <Choice label="Players can cancel" options={PLAYER_CANCEL_RULES} value={form.playerCancelUntil} disabled={off} onChange={(playerCancelUntil) => set({ playerCancelUntil })} testId="venue-configuration-cancel-until" />
                <HoursInput
                  label="One person: late from"
                  value={form.individualHoldHours}
                  disabled={off}
                  onChange={(individualHoldHours) => set({ individualHoldHours })}
                  error={problems.individualHoldHours}
                  help="Cancelling this close to the start is late."
                  testId="venue-configuration-late-individual"
                />
                <HoursInput
                  label="Group: late from"
                  value={form.groupLateHours}
                  disabled={off}
                  onChange={(groupLateHours) => set({ groupLateHours })}
                  error={problems.groupLateHours}
                  help="The same for a group booking."
                  testId="venue-configuration-late-group"
                />
                <HoursInput
                  label="Hold machines for a group invitation"
                  value={form.groupAcceptHours}
                  disabled={off}
                  onChange={(groupAcceptHours) => set({ groupAcceptHours })}
                  error={problems.groupAcceptHours}
                  help="After this, a machine that nobody accepted is free again."
                  testId="venue-configuration-group-hold"
                />
                {profile === 'booking' ? (
                  <Typography color="text.secondary" data-testid="venue-configuration-late-cost">
                    {lateCostText(form.depositAmount, form.collectionRule, form.playerCommerce)}
                  </Typography>
                ) : null}
              </Section>
            ) : null}

            {open === 'schedule' ? (
              <ScheduleSection
                venue={venue}
                canEdit={canEdit}
                canConnect={caps.accountOwner}
                onChanged={(stored, text) => {
                  keepMachines(stored)
                  setMessage({ severity: 'success', text })
                  venueCtx?.refresh?.()
                }}
              />
            ) : null}

            {open === 'ride' ? (
              <Section
                title="Ride and queue"
                intro={profile === 'theme_park' ? '' : `For the ${rides === 1 ? 'machine' : `${rides} machines`} set to run as a Theme Park ride.`}
                save={footer}
              >
                <Box>
                  <Typography variant="body2" color="text.secondary">Ride</Typography>
                  <Typography data-testid="venue-configuration-ride">
                    {ride?.name || ride?.title || (venue.lockedMediaId ? venue.lockedMediaId : 'No ride chosen yet')}
                  </Typography>
                  <Button size="small" onClick={() => openMenu('media')} sx={{ minHeight: 44, px: 0 }}>Choose the ride in Experience Library</Button>
                </Box>
                <NumberInput
                  name="targetCycleSeconds"
                  label="Ride length"
                  value={form.targetCycleSeconds}
                  disabled={off}
                  placeholder={String(titleSeconds)}
                  onChange={(targetCycleSeconds) => set({ targetCycleSeconds })}
                  error={problems.targetCycleSeconds}
                  help={form.targetCycleSeconds
                    ? `${secondsAsClock(form.targetCycleSeconds)}. Clear it to use the title's own length, ${titleSeconds} seconds.`
                    : `Blank uses the title's own length, ${titleSeconds} seconds (${secondsAsClock(titleSeconds)}).`}
                  testId="venue-configuration-cycle"
                />
                <NumberInput
                  name="targetTurnoverSeconds"
                  label="Time between rides"
                  value={form.targetTurnoverSeconds}
                  disabled={off}
                  onChange={(targetTurnoverSeconds) => set({ targetTurnoverSeconds })}
                  error={problems.targetTurnoverSeconds}
                  help="The goal for getting one rider off and the next one on."
                  testId="venue-configuration-turnover-seconds"
                />
                <NumberInput
                  name="boardingTimeoutSeconds"
                  label="Time to board after a call"
                  value={form.boardingTimeoutSeconds}
                  disabled={off}
                  onChange={(boardingTimeoutSeconds) => set({ boardingTimeoutSeconds })}
                  error={problems.boardingTimeoutSeconds}
                  help="After this, the attendant can skip the party."
                  testId="venue-configuration-boarding"
                />
                <NumberInput
                  name="maxAdhocGroupSize"
                  label="Largest party"
                  value={form.maxAdhocGroupSize}
                  disabled={off}
                  max={rides || undefined}
                  onChange={(maxAdhocGroupSize) => set({ maxAdhocGroupSize })}
                  error={problems.maxAdhocGroupSize}
                  help={rides ? 'A party cannot be larger than the number of ride machines.' : ''}
                  testId="venue-configuration-party-cap"
                />
              </Section>
            ) : null}

            {open === 'home' ? (
              <Section title="Solo mode" intro="Solo mode lets an owner run with nobody else present. It depends on the machine model, so there is nothing to set here.">
                <Box data-testid="venue-configuration-home">
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>Day pass</Typography>
                  {venue.dayPass
                    ? <Chip color={venue.dayPass.tone} label={venue.dayPass.label} data-testid="venue-configuration-day-pass" />
                    : <Typography>No machine has been set up yet.</Typography>}
                  <Typography color="text.secondary" sx={{ mt: 1 }}>
                    With a day pass, the machine can start without internet until midnight. It gets a new one each day that it is online.
                  </Typography>
                </Box>
              </Section>
            ) : null}

            {open === 'group' ? (
              <Section title="Group play" intro="Applies to group sessions that start after the change." save={footer}>
                <Choice label="How member machines reach the host" options={GROUP_TRANSPORTS} value={form.groupTransport} disabled={off} onChange={(groupTransport) => set({ groupTransport })} testId="venue-configuration-group-transport" />
                <Typography variant="body2" color="text.secondary" data-testid="venue-configuration-group-help">
                  No relay is provided yet, so a venue set to relay only cannot run group titles.
                </Typography>
              </Section>
            ) : null}

            {open === 'safety' ? (
              <Section title="Safety" intro="Changes apply from the next session." save={footer}>
                <Choice label="Who can reset a safety stop" options={SAFETY_STOP_RESET_RULES} value={form.safetyStopReset} disabled={off} onChange={(safetyStopReset) => set({ safetyStopReset })} testId="venue-configuration-safety-reset" />
                {form.safetyStopReset === 'player_or_operator' ? (
                  <TextField
                    select
                    label="Stand still for"
                    value={form.safetyStopResetHoldSeconds}
                    disabled={off}
                    onChange={(event) => set({ safetyStopResetHoldSeconds: Number(event.target.value) })}
                    inputProps={{ 'data-testid': 'venue-configuration-safety-hold' }}
                  >
                    {HOLD_SECONDS.map((seconds) => <MenuItem key={seconds} value={seconds}>{seconds} seconds</MenuItem>)}
                  </TextField>
                ) : null}
                <SpeedInput value={form.maxPlayerSpeedMps} disabled={off} error={problems.maxPlayerSpeedMps} onChange={(maxPlayerSpeedMps) => set({ maxPlayerSpeedMps })} />
                <Typography variant="body2" color="text.secondary" data-testid="venue-configuration-safety-help">
                  Machines do not enforce the maximum speed yet. When the cameras lose sight of the Player, the tread stops and starts again by itself once they see the Player.
                </Typography>
              </Section>
            ) : null}
          </Box>
        </Box>
      ) : null}
    </PageScaffold>
  )
}
