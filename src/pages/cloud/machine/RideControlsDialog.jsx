import React, { useEffect, useState } from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material'
import { endMachineCycle, sendMachineCommand, setMachineDispatchState } from '../../../api/cloud'
import { fleetTileStyle, machineDisplayName } from '../liveQueue'

function errorText(error) {
  const message = error?.message || error?.error || error
  return typeof message === 'string' ? message : 'The machine could not be changed'
}

/**
 * FR-SW-UI-018: stop, release, and end a ride from the Live Queue, for an Operator or Front Desk Agent.
 * Neither may open the machine detail.
 */
export default function RideControlsDialog({ machine, venueId, onClose, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [releasing, setReleasing] = useState(false)
  const [note, setNote] = useState(null)
  const instanceId = machine?.instanceId || ''

  useEffect(() => {
    setReleasing(false)
    setNote(null)
  }, [instanceId])

  if (!machine) return null
  const state = machine.dispatchState || 'ready'
  const stopped = machine.safetyLatched === true
  const linkDown = machine.linkUp === false

  const act = async (work, done) => {
    setBusy(true)
    setNote(null)
    const result = await work()
    setBusy(false)
    setReleasing(false)
    setNote(result.error ? { severity: 'error', text: errorText(result.error) } : { severity: 'success', text: done })
    if (!result.error) onChanged?.()
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="ride-controls-title" data-testid="ride-controls">
      <DialogTitle id="ride-controls-title">
        {releasing ? 'Release the safety stop?' : machineDisplayName(machine)}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <DialogContentText data-testid="ride-controls-state">
            {releasing
              ? 'The machine can move again once the stop is released. Check in person that the player is safe and the deck is clear first.'
              : `${stopped ? 'Safety stop' : fleetTileStyle(state).label}${machine.closedReason && !stopped ? ` · ${machine.closedReason}` : ''}`}
          </DialogContentText>
          {linkDown ? (
            <Alert severity="warning">This machine is not connected, so it cannot be stopped from here. Use the stop button on the machine.</Alert>
          ) : null}
          {note ? <Alert severity={note.severity} data-testid="ride-controls-note">{note.text}</Alert> : null}
          {!releasing && !stopped ? (
            <Button
              color="error"
              variant="contained"
              disabled={busy || linkDown}
              sx={{ minHeight: 44 }}
              data-testid="ride-safety-stop"
              onClick={() => act(() => sendMachineCommand(venueId, instanceId, { type: 'safety-stop' }), 'Safety stop sent. The machine applies it on its next ping.')}
            >
              Safety Stop
            </Button>
          ) : null}
          {!releasing && stopped ? (
            <Button
              color="success"
              variant="contained"
              disabled={busy || linkDown}
              sx={{ minHeight: 44 }}
              data-testid="ride-safety-start"
              onClick={() => setReleasing(true)}
            >
              Safety Start
            </Button>
          ) : null}
          {!releasing && !stopped && state === 'closed' ? (
            <Button
              variant="outlined"
              disabled={busy}
              sx={{ minHeight: 44 }}
              data-testid="ride-return"
              onClick={() => act(() => setMachineDispatchState(venueId, instanceId, { state: 'ready' }), 'Machine back in service.')}
            >
              Return to Service
            </Button>
          ) : null}
          {!releasing && state === 'in_cycle' ? (
            <Button
              variant="outlined"
              disabled={busy}
              sx={{ minHeight: 44 }}
              data-testid="ride-end"
              onClick={() => act(() => endMachineCycle(venueId, instanceId), 'Ride ended. The machine is unloading.')}
            >
              End Cycle
            </Button>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={releasing ? () => setReleasing(false) : onClose} disabled={busy} sx={{ minHeight: 44 }}>
          {releasing ? 'Cancel' : 'Close'}
        </Button>
        {releasing ? (
          <Button
            color="success"
            variant="contained"
            disabled={busy}
            sx={{ minHeight: 44 }}
            data-testid="ride-safety-start-confirm"
            onClick={() => act(() => sendMachineCommand(venueId, instanceId, { type: 'safety-start' }), 'Safety start sent. The machine releases the stop on its next ping.')}
          >
            Release stop
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  )
}
