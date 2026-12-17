import React, { useState } from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material'
import { createCalendarBlock } from '../../api/cloud'

const KINDS = [['maintenance', 'Maintenance'], ['internal', 'Staff use']]

/** FR-SW-SVC-030: takes one machine out of booking for part of a day. `times` are the day's steps, opening to closing. */
export default function MaintenanceBlockDialog({ machines, times, timeLabel, canConfirm, nowMs, onClose, onSaved }) {
  const open = times.slice(0, -1).filter((time, index) => Date.parse(times[index + 1]) > nowMs)
  const [form, setForm] = useState({ machineId: machines[0]?.instanceId || '', type: 'maintenance', startTime: open[0] || '', endTime: '', reason: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [covered, setCovered] = useState(0)
  const set = (patch) => { setError(''); setCovered(0); setForm((current) => ({ ...current, ...patch })) }
  const ends = times.filter((time) => Date.parse(time) > Date.parse(form.startTime || ''))
  const endTime = ends.includes(form.endTime) ? form.endTime : ends[0] || ''

  const save = async () => {
    setBusy(true)
    const result = await createCalendarBlock(form.machineId, {
      type: form.type, startTime: form.startTime, endTime, reason: form.reason.trim(), ...(covered ? { confirmConflict: true } : {}),
    })
    setBusy(false)
    if (result.code === 'CALENDAR_CONFLICT' && result.details?.conflictType === 'reservation' && form.type === 'maintenance') {
      if (canConfirm) setCovered(result.details.count || 1)
      else setError('There is a booking in that time. A Venue Administrator can block it, or choose another time.')
      return
    }
    if (result.error) {
      setError(result.code === 'CALENDAR_CONFLICT' ? 'The machine is already taken in that time. Choose another time.' : result.error)
      return
    }
    const told = result.data?.notifications?.length || 0
    onSaved(`${machines.find((machine) => machine.instanceId === form.machineId)?.displayName || form.machineId} is blocked from ${timeLabel(form.startTime)} to ${timeLabel(endTime)}${
      told ? `. ${told} ${told === 1 ? 'Player was' : 'Players were'} told. Move or cancel their bookings.` : ''}`)
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Block a machine</DialogTitle>
      <DialogContent data-testid="block-dialog">
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField select label="Machine" value={form.machineId} onChange={(event) => set({ machineId: event.target.value })}>
            {machines.map((machine) => <MenuItem key={machine.instanceId} value={machine.instanceId}>{machine.displayName || machine.instanceId}</MenuItem>)}
          </TextField>
          <TextField select label="For" value={form.type} onChange={(event) => set({ type: event.target.value })}>
            {KINDS.map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
          <Stack direction="row" spacing={2}>
            <TextField select label="From" value={form.startTime} onChange={(event) => set({ startTime: event.target.value })} fullWidth>
              {open.map((time) => <MenuItem key={time} value={time}>{timeLabel(time)}</MenuItem>)}
            </TextField>
            <TextField select label="Until" value={endTime} onChange={(event) => set({ endTime: event.target.value })} fullWidth>
              {ends.map((time) => <MenuItem key={time} value={time}>{timeLabel(time)}</MenuItem>)}
            </TextField>
          </Stack>
          <TextField label="Reason (optional)" value={form.reason} onChange={(event) => set({ reason: event.target.value })} inputProps={{ maxLength: 120 }} />
          {open.length ? null : <Alert severity="info">The venue has closed for this day. Choose another day.</Alert>}
          {error ? <Alert severity="error">{error}</Alert> : null}
          {covered ? (
            <Alert severity="warning" data-testid="block-covers">
              {`${covered === 1 ? 'A booking is' : `${covered} bookings are`} in that time. Each Player is told, and you move or cancel the ${covered === 1 ? 'booking' : 'bookings'} afterwards.`}
            </Alert>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button variant="contained" color={covered ? 'warning' : 'primary'} disabled={busy || !form.machineId || !form.startTime || !endTime} onClick={save}>
          {covered ? 'Block anyway' : 'Block'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
