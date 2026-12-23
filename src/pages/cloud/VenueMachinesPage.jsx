import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import LoadingOverlay from '../../components/shared/LoadingOverlay'
import PageScaffold from '../../components/shared/PageScaffold'
import { cloudCapabilities } from '../../auth/rolePermissions'
import { useAuth } from '../../auth/useAuth'
import { getMachineLive, getVenue, listVenues, patchVenue } from '../../api/cloud'
import { useVenue } from '../../session/VenueContext'
import MachineViewFrame from './machine/MachineViewFrame'
import PartsOrderDialog from './PartsOrderDialog'
import { refusalText } from './settings/settingsErrors'
import { TYPES, profileOf } from './settings/venueSettingsForm'

const EMPTY = { instanceId: '', displayName: '', ride: false }

const DISPATCH_LABEL = {
  ready: 'Ready',
  loading: 'Loading',
  in_cycle: 'In Cycle',
  unloading: 'Unloading',
  closed: 'Closed',
}

function machineStatusLabel(machine) {
  if (machine.registrationPending || machine.status === 'pending_registration') {
    return 'Pending registration'
  }
  if (machine.dispatchState && DISPATCH_LABEL[machine.dispatchState]) {
    return DISPATCH_LABEL[machine.dispatchState]
  }
  if (machine.linkUp === false) return 'Link down'
  if (machine.linkUp === true) return 'Online'
  if (machine.healthState && machine.healthState !== 'unknown') return machine.healthState
  return 'Not linked'
}

export default function VenueMachinesPage() {
  const venueCtx = useVenue()
  const canEdit = cloudCapabilities(useAuth().user).venueAdmin
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [venues, setVenues] = useState([])
  const [venueId, setVenueId] = useState(venueCtx?.venueId || '')
  const [machines, setMachines] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [viewId, setViewId] = useState('')
  const [live, setLive] = useState(null)
  const [bookings, setBookings] = useState(0)
  const [partsFor, setPartsFor] = useState(null)

  const load = useCallback(async (id) => {
    setLoading(true)
    const listed = await listVenues()
    if (listed.error) {
      setError(listed.error)
      setLoading(false)
      return
    }
    const nextVenues = listed.data?.venues || []
    setVenues(nextVenues)
    const chosen = nextVenues.some((item) => item.venueId === id)
      ? id
      : (nextVenues.find((item) => item.venueId === venueCtx?.venueId)?.venueId || nextVenues[0]?.venueId || '')
    setVenueId(chosen)
    if (!chosen) {
      setMachines([])
      setError('')
      setLoading(false)
      return
    }
    const detail = await getVenue(chosen)
    if (detail.error) {
      setError(detail.error)
      setLoading(false)
      return
    }
    setMachines(detail.data?.venue?.machines || [])
    setError('')
    setLoading(false)
  }, [venueCtx?.venueId])

  useEffect(() => {
    if (venueCtx && venueCtx.ready === false) return
    load(venueCtx?.venueId || '')
  }, [load, venueCtx])

  useEffect(() => {
    if (!viewId || !venueId) {
      setLive(null)
      return undefined
    }
    let cancelled = false
    const pull = async () => {
      const result = await getMachineLive(venueId, viewId)
      if (!cancelled && result.data) setLive(result.data)
    }
    pull()
    const timer = setInterval(pull, 2000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [viewId, venueId])

  const profile = profileOf(venues.find((item) => item.venueId === venueId))
  const canRide = profile === 'booking' || profile === 'training'
  const before = machines.find((machine) => machine.instanceId === form.instanceId)
  const rideChanged = canRide && form.ride !== (before?.policyProfile === 'theme_park')

  const save = async (force) => {
    if (!venueId) return
    setSaving(true)
    setMessage('')
    const result = await patchVenue(venueId, {
      machine: {
        ...(form.instanceId ? { instanceId: form.instanceId } : {}),
        displayName: form.displayName,
        ...(rideChanged ? { policyProfile: form.ride ? 'theme_park' : null } : {}),
      },
      ...(force ? { force } : {}),
    }, { quiet: true })
    setSaving(false)
    if (result.code === 'SCHEDULE_ORPHANS') {
      setBookings(result.details?.count || 1)
      return
    }
    setBookings(0)
    if (result.error) {
      setMessage(refusalText(result))
      return
    }
    const cancelled = result.data?.bookingsCancelled || 0
    setForm(EMPTY)
    setMessage(`${form.instanceId ? 'Machine updated.' : 'Machine added.'}${cancelled ? ` ${cancelled} booking${cancelled === 1 ? ' was' : 's were'} cancelled and refunded.` : ''}`)
    setMachines(result.data?.venue?.machines || [])
    // The menu shows Live Queue while a machine here runs as a ride.
    if (rideChanged) venueCtx?.refresh?.()
  }

  const viewing = machines.find((machine) => machine.instanceId === viewId) || null

  if (viewing) {
    return (
      <MachineViewFrame
        title={viewing.displayName || 'Machine'}
        backLabel="Machines"
        onBack={() => setViewId('')}
        venueId={venueId}
        instanceId={viewing.instanceId}
        live={live}
        onOpenInstance={setViewId}
      />
    )
  }

  return (
    <PageScaffold
      title="Machines"
      category="Operations"
      description="Add a machine to this venue. The new machine stays Pending registration until the treadmill registers to that instance id. A simulator run adds its own machines for the rehearsal. View opens the machine."
    >
      <LoadingOverlay open={loading || saving} message={saving ? 'Saving the machine…' : 'Loading machines…'} />
      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity="info" sx={{ mb: 2 }} data-testid="venue-machines-message">{message}</Alert>}
      {!loading && !error && (
        <Stack spacing={2} data-testid="venue-machines">
          {venues.length > 1 ? (
            <TextField
              select
              label="Venue"
              value={venueId}
              onChange={(event) => load(event.target.value)}
              SelectProps={{ native: true }}
              inputProps={{ 'data-testid': 'venue-machines-venue' }}
            >
              {venues.map((item) => (
                <option key={item.venueId} value={item.venueId}>{item.name || item.venueId}</option>
              ))}
            </TextField>
          ) : null}
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Status</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {machines.map((machine, index) => (
                <TableRow
                  key={machine.instanceId}
                  sx={index % 2 === 1 ? { bgcolor: 'rgba(255,255,255,0.045)' } : undefined}
                >
                  <TableCell>
                    {machine.displayName}
                    {canRide && machine.policyProfile === 'theme_park' ? (
                      <Typography variant="body2" color="text.secondary" data-testid={`venue-machine-ride-${machine.instanceId}`}>Runs as a Theme Park ride</Typography>
                    ) : null}
                  </TableCell>
                  <TableCell>{machineStatusLabel(machine)}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => setViewId(machine.instanceId)}
                      data-testid={`venue-machine-view-${machine.instanceId}`}
                    >
                      View
                    </Button>
                    {canEdit ? (
                      <Button
                        size="small"
                        data-testid={`venue-machine-edit-${machine.instanceId}`}
                        onClick={() => setForm({
                          instanceId: machine.instanceId,
                          displayName: machine.displayName,
                          ride: machine.policyProfile === 'theme_park',
                        })}
                      >
                        Edit
                      </Button>
                    ) : null}
                    {canEdit && !machine.registrationPending && machine.status !== 'pending_registration' ? (
                      <Button size="small" data-testid={`venue-machine-parts-${machine.instanceId}`} onClick={() => setPartsFor(machine)}>
                        Order parts
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
              {!machines.length ? (
                <TableRow>
                  <TableCell colSpan={3}>No machines at this venue yet.</TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
          {canEdit ? <>
          <Typography variant="h6">{form.instanceId ? 'Edit machine' : 'Add a machine'}</Typography>
          <TextField
            label="Name"
            value={form.displayName}
            onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))}
            inputProps={{ 'data-testid': 'venue-machine-name' }}
          />
          {canRide ? (
            <TextField
              select
              label="How this machine runs"
              value={form.ride ? 'ride' : 'venue'}
              onChange={(event) => setForm((current) => ({ ...current, ride: event.target.value === 'ride' }))}
              helperText={form.ride ? 'Riders wait in the Live Queue for this machine, and nobody can book it.' : ''}
              inputProps={{ 'data-testid': 'venue-machine-runs' }}
            >
              <MenuItem value="venue">Same as the venue ({TYPES[profile].label})</MenuItem>
              <MenuItem value="ride">Theme Park ride</MenuItem>
            </TextField>
          ) : null}
          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={() => save()} disabled={saving || !venueId} data-testid="venue-machine-save">
              {form.instanceId ? 'Save machine' : 'Add machine'}
            </Button>
            {form.instanceId ? <Button onClick={() => setForm(EMPTY)}>Cancel</Button> : null}
          </Stack>
          </> : null}
        </Stack>
      )}
      {partsFor ? <PartsOrderDialog machine={partsFor} onClose={() => setPartsFor(null)} /> : null}
      {bookings ? (
        <Dialog open onClose={saving ? undefined : () => setBookings(0)} maxWidth="xs" fullWidth data-testid="machine-bookings-dialog">
          <DialogTitle>Cancel {bookings === 1 ? '1 booking' : `${bookings} bookings`}?</DialogTitle>
          <DialogContent>
            <Typography>
              {form.displayName} has {bookings === 1 ? 'an upcoming booking' : `${bookings} upcoming bookings`}. To change how it runs, {bookings === 1 ? 'it is' : 'they are'} cancelled. Each Player gets a full refund and a notice.
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setBookings(0)} disabled={saving}>Keep as it is</Button>
            <Button color="error" variant="contained" disabled={saving} onClick={() => save('cancel')} data-testid="machine-bookings-confirm">Cancel and change</Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </PageScaffold>
  )
}
