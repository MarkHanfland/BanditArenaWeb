import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { getVenue, listVenues, patchVenue } from '../../api/cloud'
import { useVenue } from '../../session/VenueContext'

const EMPTY = { instanceId: '', displayName: '', localApiUrl: '' }

export default function VenueMachinesPage() {
  const venueCtx = useVenue()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [venues, setVenues] = useState([])
  const [venueId, setVenueId] = useState(venueCtx?.venueId || '')
  const [machines, setMachines] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)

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

  const save = async () => {
    if (!venueId) return
    setSaving(true)
    setMessage('')
    const result = await patchVenue(venueId, {
      machine: {
        ...(form.instanceId ? { instanceId: form.instanceId } : {}),
        displayName: form.displayName,
        localApiUrl: form.localApiUrl,
      },
    })
    setSaving(false)
    if (result.error) {
      setMessage(result.error)
      return
    }
    setForm(EMPTY)
    setMessage(form.instanceId ? 'Machine updated.' : 'Machine added.')
    setMachines(result.data?.venue?.machines || [])
  }

  return (
    <PageScaffold
      title="Machines"
      category="Operations"
      description="Every machine belongs to this venue. Name it here. The venue console reaches the machine through its cloud link, not through a browser address."
    >
      {loading && <CircularProgress size={24} />}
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
                <TableCell>Web address</TableCell>
                <TableCell>Status</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {machines.map((machine) => (
                <TableRow key={machine.instanceId}>
                  <TableCell>{machine.displayName}</TableCell>
                  <TableCell>{machine.localApiUrl || 'Not set'}</TableCell>
                  <TableCell>{machine.status}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      onClick={() => setForm({
                        instanceId: machine.instanceId,
                        displayName: machine.displayName,
                        localApiUrl: machine.localApiUrl,
                      })}
                    >
                      Edit
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!machines.length ? (
                <TableRow>
                  <TableCell colSpan={4}>No machines at this venue yet.</TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
          <Typography variant="h6">{form.instanceId ? 'Edit machine' : 'Add a machine'}</Typography>
          <TextField
            label="Name"
            value={form.displayName}
            onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))}
            inputProps={{ 'data-testid': 'venue-machine-name' }}
          />
          <TextField
            label="Web address"
            placeholder="http://192.168.1.20:9724"
            value={form.localApiUrl}
            onChange={(event) => setForm((current) => ({ ...current, localApiUrl: event.target.value }))}
            inputProps={{ 'data-testid': 'venue-machine-address' }}
          />
          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={save} disabled={saving || !venueId} data-testid="venue-machine-save">
              {form.instanceId ? 'Save machine' : 'Add machine'}
            </Button>
            {form.instanceId ? <Button onClick={() => setForm(EMPTY)}>Cancel</Button> : null}
          </Stack>
        </Stack>
      )}
    </PageScaffold>
  )
}
