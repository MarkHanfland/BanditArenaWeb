import React, { useEffect, useState } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import { createCalendarLink, listIntegrationClients, setSchedulingMode } from '../../../api/cloud'
import { refusalText } from './settingsErrors'
import { downloadBookings } from './BookingList'
import { Choice, Section } from './parts'

const OWNERS = [
  { value: 'bandit', label: 'Bandit', description: 'Players and staff book here.' },
  { value: 'external', label: 'Another booking system', description: 'Only that system makes bookings. Staff can still start walk-ins here.' },
]

function CalendarLink({ venue, canEdit }) {
  const [createdAt, setCreatedAt] = useState(venue.icalTokenRotatedAt || '')
  const [url, setUrl] = useState('')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)

  const create = async () => {
    setAsking(false)
    setBusy(true)
    const result = await createCalendarLink(venue.venueId)
    setBusy(false)
    if (result.error || !result.url) {
      setNote({ severity: 'error', text: refusalText(result) || 'The link could not be created. Try again.' })
      return
    }
    setUrl(result.url)
    setCreatedAt(new Date().toISOString())
    setNote(null)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setNote({ severity: 'success', text: 'Copied.' })
    } catch {
      setNote({ severity: 'info', text: 'Select the link and copy it.' })
    }
  }

  return (
    <Box>
      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>Calendar link</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Shows when each machine is busy in Google Calendar, Outlook or Apple Calendar. It never names a Player. Anyone with the link can read it.
      </Typography>
      <Typography variant="body2" data-testid="calendar-link-status" sx={{ mb: 1 }}>
        {createdAt ? `A link was created on ${new Date(createdAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}.` : 'No link yet.'}
      </Typography>
      {url ? (
        <Stack spacing={1} sx={{ mb: 1 }}>
          <Alert severity="warning">Copy the link now. It is shown only once.</Alert>
          <TextField fullWidth label="Calendar link" value={url} InputProps={{ readOnly: true }} inputProps={{ 'data-testid': 'calendar-link-url' }} onFocus={(event) => event.target.select()} />
          <Box><Button variant="outlined" onClick={copy} data-testid="calendar-link-copy">Copy link</Button></Box>
        </Stack>
      ) : null}
      {note ? <Alert severity={note.severity} sx={{ mb: 1 }}>{note.text}</Alert> : null}
      {canEdit ? (
        <Button variant={createdAt ? 'text' : 'outlined'} disabled={busy} onClick={createdAt ? () => setAsking(true) : create} data-testid="calendar-link-create" sx={{ minHeight: 44 }}>
          {createdAt ? 'Replace the link' : 'Create a link'}
        </Button>
      ) : null}
      {asking ? (
        <Dialog open onClose={() => setAsking(false)} maxWidth="xs">
          <DialogTitle>Replace the calendar link?</DialogTitle>
          <DialogContent><Typography>The link in use now stops working. Every calendar that uses it needs the new one.</Typography></DialogContent>
          <DialogActions>
            <Button onClick={() => setAsking(false)}>Keep it</Button>
            <Button variant="contained" onClick={create} data-testid="calendar-link-replace">Replace</Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Box>
  )
}

/** FR-SW-SVC-034: which system owns the schedule, and the read-only calendar feed. */
export default function ScheduleSection({ venue, canEdit, canConnect, onChanged }) {
  const mode = venue.schedulingMode === 'external' ? 'external' : 'bandit'
  const stored = { owner: mode, clientId: venue.externalClientId || '', url: venue.externalUrl || '' }
  const [form, setForm] = useState(stored)
  const [clients, setClients] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [bookings, setBookings] = useState(0)

  useEffect(() => {
    if (!canConnect) return undefined
    let cancelled = false
    listIntegrationClients().then((result) => {
      if (cancelled) return
      setClients((result.data?.clients || []).filter((client) => client.status === 'active' && client.siteIds?.includes(venue.venueId)))
      if (result.error) setError(result.error)
    })
    return () => { cancelled = true }
  }, [canConnect, venue.venueId])

  const external = form.owner === 'external'
  const changed = JSON.stringify(form) !== JSON.stringify(stored)
  const urlProblem = external && form.url && !/^https:\/\/\S+$/.test(form.url) ? 'Start the address with https://' : ''
  const currentName = clients?.find((client) => client.clientId === stored.clientId)?.name

  const submit = async (force) => {
    setBusy(true)
    setError('')
    const result = await setSchedulingMode(venue.venueId, {
      mode: form.owner,
      ...(external ? { integrationClientId: form.clientId, externalUrl: form.url } : {}),
      ...(force ? { force } : {}),
    })
    setBusy(false)
    if (result.code === 'SCHEDULE_ORPHANS') {
      setBookings(result.details?.count || 1)
      return
    }
    setBookings(0)
    if (result.error) {
      setError(refusalText(result))
      return
    }
    if (result.data?.exportedBookings?.length) downloadBookings(result.data.exportedBookings)
    onChanged(result.data.venue, external
      ? 'Saved. The other system makes the bookings from now on.'
      : 'Saved. Players and staff book in Bandit.')
  }

  return (
    <Section title="Booking system" intro="Choose which system makes the bookings for this venue.">
      {canConnect ? (
        <>
          <Choice label="Bookings are made in" options={OWNERS} value={form.owner} disabled={!canEdit} testId="schedule-owner" onChange={(owner) => setForm({ ...form, owner })} />
          {external && clients && !clients.length ? (
            <Alert severity="info" data-testid="schedule-no-client">
              No booking system is connected to this venue yet. Contact Bandit support to connect one.
            </Alert>
          ) : null}
          {external && clients?.length ? (
            <>
              <TextField select label="Connected system" value={form.clientId} disabled={!canEdit} onChange={(event) => setForm({ ...form, clientId: event.target.value })} inputProps={{ 'data-testid': 'schedule-client' }}>
                {clients.map((client) => <MenuItem key={client.clientId} value={client.clientId}>{client.name}</MenuItem>)}
              </TextField>
              <TextField
                label="Its booking page"
                value={form.url}
                disabled={!canEdit}
                error={Boolean(urlProblem)}
                helperText={urlProblem || 'The address of the other system, kept for your staff. Optional.'}
                onChange={(event) => setForm({ ...form, url: event.target.value.trim() })}
                inputProps={{ 'data-testid': 'schedule-url' }}
              />
            </>
          ) : null}
        </>
      ) : (
        <Typography data-testid="schedule-owner-text">
          {mode === 'external' ? 'Bookings are made in another booking system.' : 'Bookings are made in Bandit.'}
          {' '}An Account Owner can change this.
        </Typography>
      )}
      {mode === 'external' && currentName ? <Typography variant="body2" color="text.secondary">Connected now: {currentName}</Typography> : null}
      {error ? <Alert severity="error" data-testid="schedule-error">{error}</Alert> : null}
      {canConnect && canEdit ? (
        <Stack direction="row" spacing={1}>
          <Button variant="contained" disabled={busy || !changed || Boolean(urlProblem) || (external && !form.clientId)} onClick={() => submit()} data-testid="schedule-save" sx={{ minHeight: 44, px: 3 }}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
          {changed ? <Button disabled={busy} onClick={() => setForm(stored)}>Discard changes</Button> : null}
        </Stack>
      ) : null}
      <CalendarLink venue={venue} canEdit={canEdit} />

      {bookings ? (
        <Dialog open onClose={busy ? undefined : () => setBookings(0)} maxWidth="sm" fullWidth data-testid="schedule-bookings-dialog">
          <DialogTitle>{bookings === 1 ? 'There is 1 upcoming booking' : `There are ${bookings} upcoming bookings`}</DialogTitle>
          <DialogContent>
            <Typography sx={{ mb: 1 }}>The other system does not know about {bookings === 1 ? 'it' : 'them'}. Choose what happens:</Typography>
            <Typography component="ul" sx={{ m: 0, pl: 3 }}>
              <li><strong>Keep and download</strong> leaves the bookings as they are and saves a list, so you can add them to the other system.</li>
              <li><strong>Cancel and refund</strong> cancels them. Each Player gets a full refund and a notice.</li>
            </Typography>
          </DialogContent>
          <DialogActions sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Button onClick={() => setBookings(0)} disabled={busy}>Go back</Button>
            <Button color="error" disabled={busy} onClick={() => submit('cancel')} data-testid="schedule-cancel-bookings">Cancel and refund</Button>
            <Button variant="contained" disabled={busy} onClick={() => submit('export')} data-testid="schedule-export-bookings">Keep and download</Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Section>
  )
}
