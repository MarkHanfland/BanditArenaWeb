import React, { useEffect, useState } from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from '@mui/material'
import { endMachineCycle, setMachineDispatchState } from '../../../api/cloud'
import SafetyStopConfirmDialog from '../../../components/shared/SafetyStopConfirmDialog'
import { MachineNotes } from '../../../session/useMachineCommands'
import { fleetTileStyle, machineDisplayName } from '../liveQueue'

/**
 * FR-SW-UI-018: stop, release, and end a ride from the Live Queue, for an Operator or Front Desk Agent.
 * Neither may open the machine detail.
 */
export default function RideControlsDialog({ machine, venueId, commands, onClose, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [releasing, setReleasing] = useState(false)
  const [stopping, setStopping] = useState(false)
  const instanceId = machine?.instanceId || ''

  useEffect(() => {
    setReleasing(false)
    setStopping(false)
  }, [instanceId])

  if (!machine) return null
  const state = machine.dispatchState || 'ready'
  const stopped = machine.safetyLatched === true
  const linkDown = machine.linkUp === false

  const name = machineDisplayName(machine)

  const act = async (work, done) => {
    setBusy(true)
    const result = await work()
    setBusy(false)
    if (result.error) commands.say(instanceId, { severity: 'error', text: result.error })
    else commands.say(instanceId, result.data?.machineAsked === false
      ? { severity: 'warning', text: result.data.message }
      : { severity: 'success', text: done })
    if (!result.error) onChanged?.()
  }

  const send = async (type) => {
    setStopping(false)
    setReleasing(false)
    setBusy(true)
    await commands.ask(instanceId, { type }, { machineName: name })
    setBusy(false)
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="ride-controls-title" data-testid="ride-controls">
      <DialogTitle id="ride-controls-title">
        {releasing ? 'Release the safety stop?' : name}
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
          {machine.startError && state === 'loading' ? <Alert severity="error">{`The ride did not start: ${machine.startError}`}</Alert> : null}
          {machine.startStatus === 'no_answer' ? <Alert severity="warning">The machine has not answered since the ride was dispatched. Check it.</Alert> : null}
          <MachineNotes notes={commands.notes.filter((note) => note.key.startsWith(instanceId))} onClose={commands.clear} testId="ride-controls-note" />
          {!releasing && !stopped ? (
            <Button
              color="error"
              variant="contained"
              disabled={busy || linkDown}
              sx={{ minHeight: 44 }}
              data-testid="ride-safety-stop"
              onClick={() => setStopping(true)}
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
            onClick={() => send('safety-start')}
          >
            Release stop
          </Button>
        ) : null}
      </DialogActions>
      <SafetyStopConfirmDialog
        open={stopping}
        targetLabel={name}
        onCancel={() => setStopping(false)}
        onConfirm={() => send('safety-stop')}
      />
    </Dialog>
  )
}
