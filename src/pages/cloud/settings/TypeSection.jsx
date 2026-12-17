import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Radio, Stack, Typography,
} from '@mui/material'
import { patchVenue } from '../../../api/cloud'
import { refusalText } from './settingsErrors'
import { Section } from './parts'
import { BookingList } from './BookingList'
import { TYPES, profileOf, rideMachines } from './venueSettingsForm'

const ORDER = ['booking', 'theme_park', 'training', 'home']

/** FR-SW-CFG-009: says what a new venue type changes and cancels, and changes it only after a yes. */
function ChangeTypeDialog({ venue, to, onClose, onChanged }) {
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const from = profileOf(venue)
  const wanted = {
    policyProfile: to,
    ...(to === 'home' ? { siteKind: 'home' } : {}),
    ...(from === 'home' ? { siteKind: 'commercial' } : {}),
  }
  const rides = from === 'theme_park' ? 0 : rideMachines(venue).length

  const body = JSON.stringify(wanted)
  const check = useCallback(async () => {
    setError('')
    setPreview(null)
    const result = await patchVenue(venue.venueId, { ...JSON.parse(body), preview: true }, { quiet: true })
    if (result.error) setError(refusalText(result))
    else setPreview(result.data?.preview || { activeSessions: 0, bookingCount: 0, bookings: [] })
  }, [body, venue.venueId])

  useEffect(() => { check() }, [check])

  const count = preview?.bookingCount || 0
  const running = preview?.activeSessions || 0

  const change = async () => {
    setBusy(true)
    const result = await patchVenue(venue.venueId, { ...wanted, ...(count ? { force: 'cancel' } : {}) }, { quiet: true })
    setBusy(false)
    if (!result.error) {
      onChanged(result.data.venue, result.data.bookingsCancelled || 0)
      return
    }
    // A booking was made, or a session started, after the count was shown.
    if (result.code === 'SCHEDULE_ORPHANS' || result.code === 'POLICY_PROFILE_SESSION_ACTIVE') await check()
    setError(refusalText(result))
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth data-testid="type-change-dialog">
      <DialogTitle>Change to {TYPES[to].label}?</DialogTitle>
      <DialogContent>
        <Typography>{venue.name} will change from {TYPES[from].label} to {TYPES[to].label}.</Typography>
        <Typography component="ul" sx={{ my: 1, pl: 3 }} data-testid="type-change-effects">
          {TYPES[to].changes.map((text) => <li key={text}>{text}</li>)}
          {rides ? <li>The {rides === 1 ? 'machine' : `${rides} machines`} set to run as a Theme Park ride will follow the venue again.</li> : null}
        </Typography>
        {!preview && !error ? <CircularProgress size={24} aria-label="Checking bookings and sessions" /> : null}
        {running ? (
          <Alert severity="warning" data-testid="type-change-running" action={<Button color="inherit" size="small" onClick={check}>Check again</Button>}>
            {running === 1 ? 'A session is running.' : `${running} sessions are running.`} Change the venue type when {running === 1 ? 'it ends' : 'they end'}.
          </Alert>
        ) : null}
        {preview && !running ? (
          <Alert severity={count ? 'warning' : 'success'} data-testid="type-change-bookings">
            {count
              ? `${count} upcoming booking${count === 1 ? '' : 's'} will be cancelled. Each Player gets a full refund and a notice.`
              : 'No upcoming booking is affected.'}
          </Alert>
        ) : null}
        {preview && !running && count ? <BookingList bookings={preview.bookings} timeZone={venue.timezone} /> : null}
        {error ? (
          <Alert severity="error" sx={{ mt: 1 }} data-testid="type-change-error" action={preview ? null : <Button color="inherit" size="small" onClick={check}>Try again</Button>}>
            {error}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Keep {TYPES[from].label}</Button>
        <Button
          variant="contained"
          color={count ? 'error' : 'primary'}
          disabled={!preview || Boolean(running) || busy}
          onClick={change}
          data-testid="type-change-confirm"
        >
          {busy ? 'Changing…' : (count ? `Cancel ${count === 1 ? 'the booking' : `${count} bookings`} and change` : `Change to ${TYPES[to].label}`)}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default function TypeSection({ venue, canEdit, cloudAdmin, onChanged }) {
  const current = profileOf(venue)
  const [picked, setPicked] = useState(current)
  const [changing, setChanging] = useState(false)
  useEffect(() => { setPicked(current) }, [current])
  // A home site stays a home, and only Bandit sets one up (FR-SW-CFG-009).
  const choices = ORDER.filter((type) => type === current || cloudAdmin || (current !== 'home' && type !== 'home'))

  return (
    <Section title="Venue type" intro="The venue type decides how players get on a machine, and which screens and settings you see.">
      <Stack spacing={1} role="radiogroup" aria-label="Venue type">
        {choices.map((type) => (
          <Box
            key={type}
            component="label"
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 0.5,
              p: 1,
              minHeight: 44,
              border: 1,
              borderColor: picked === type ? 'primary.main' : 'divider',
              borderRadius: 1,
              cursor: canEdit ? 'pointer' : 'default',
            }}
          >
            <Radio
              checked={picked === type}
              disabled={!canEdit}
              onChange={() => setPicked(type)}
              name="venue-type"
              value={type}
              inputProps={{ 'data-testid': `venue-type-${type}` }}
            />
            <Box sx={{ pt: 0.75 }}>
              <Typography sx={{ fontWeight: 600 }}>{TYPES[type].label}{type === current ? ' (now)' : ''}</Typography>
              <Typography variant="body2" color="text.secondary">{TYPES[type].description}</Typography>
            </Box>
          </Box>
        ))}
      </Stack>
      {current === 'home' && !cloudAdmin ? (
        <Typography variant="body2" color="text.secondary">A home stays a home. Contact Bandit support to change it.</Typography>
      ) : null}
      {canEdit && choices.length > 1 ? (
        <Box>
          <Button
            variant="contained"
            disabled={picked === current}
            onClick={() => setChanging(true)}
            data-testid="venue-type-change"
            sx={{ minHeight: 44 }}
          >
            {picked === current ? 'Change venue type' : `Review the change to ${TYPES[picked].label}`}
          </Button>
        </Box>
      ) : null}
      {changing ? (
        <ChangeTypeDialog
          venue={venue}
          to={picked}
          onClose={() => setChanging(false)}
          onChanged={(stored, cancelled) => {
            setChanging(false)
            onChanged(stored, cancelled)
          }}
        />
      ) : null}
    </Section>
  )
}
