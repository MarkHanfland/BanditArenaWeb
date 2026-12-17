import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, Tooltip } from '@mui/material'
import LoadingOverlay from '../../../components/shared/LoadingOverlay'
import PageScaffold from '../../../components/shared/PageScaffold'
import SafetyStopConfirmDialog from '../../../components/shared/SafetyStopConfirmDialog'
import { dropPartyRider, endMachineCycle, getDispatchQueue, reassignPartyBay, setMachineDispatchState } from '../../../api/cloud/client'
import { useVenue } from '../../../session/VenueContext'
import { MachineNotes, useMachineCommands } from '../../../session/useMachineCommands'
import { machineLiveStatus, secondsSinceSeen } from '../venueDashboard'
import { canTakeParty, gateNeedsAttendant, idleGateChecklist, machineTileStyle, partyContext, safetyGateRows, showSafetyGate } from '../liveQueue'
import MachineDetail from './MachineDetail'
import TitleSwitchDialog from './TitleSwitchDialog'

const SOLO_TITLE_PROFILES = new Set(['home', 'booking', 'training'])

function linkHealthLabel(machine, profile) {
  const age = secondsSinceSeen(machine?.lastSeen, new Date())
  if (machine?.linkUp === true) {
    return age == null ? 'Online' : `Online • Ping ${age}s ago`
  }
  if (profile === 'home' && machine?.playerSession?.dayPassValid === true) return 'Day Pass Valid'
  return age == null ? 'Offline' : `Offline • Ping ${age}s ago`
}

function toneColor(tone) {
  if (tone === 'success') return 'success'
  if (tone === 'error') return 'error'
  if (tone === 'warning') return 'warning'
  if (tone === 'info') return 'info'
  return 'default'
}

export default function MachineViewFrame({
  title,
  backLabel,
  onBack,
  venueId,
  instanceId,
  live,
  dispatchQueue = null,
  onOpenInstance,
  onDispatchChanged,
  commands: shared = null,
}) {
  const venueCtx = useVenue()
  const profile = venueCtx?.venue?.policyProfile || 'booking'
  const machine = live?.machine && typeof live.machine === 'object' ? live.machine : {}
  const status = machineLiveStatus(machine, machine)
  const [fetchedQueue, setFetchedQueue] = useState(null)
  const queue = dispatchQueue || fetchedQueue
  const dispatchMachine = useMemo(
    () => (queue?.machines || []).find((item) => item.instanceId === instanceId) || null,
    [queue, instanceId],
  )
  const party = useMemo(
    () => partyContext(dispatchMachine, queue?.machines || [], queue?.waitlist || []),
    [dispatchMachine, queue],
  )
  const gateRows = useMemo(
    () => safetyGateRows(dispatchMachine || {}, machine),
    [dispatchMachine, machine],
  )
  const readyBay = (queue?.machines || []).find((item) => canTakeParty(item) && item.instanceId !== instanceId) || null
  const gate = {
    show: profile === 'theme_park' && showSafetyGate(dispatchMachine),
    rows: gateRows,
    needsAction: gateNeedsAttendant(dispatchMachine, machine),
    canReassign: Boolean(readyBay),
  }
  const session = machine.playerSession && typeof machine.playerSession === 'object' ? machine.playerSession : null
  const groupId = String(
    session?.groupId
    || session?.groupBookingId
    || session?.playGroupId
    || machine.groupSessionId
    || '',
  ).trim()
  // Home household runs are always solo for title switching; ignore stale group ids.
  const solo = profile === 'home' || !groupId
  const [stopOpen, setStopOpen] = useState(false)
  const [startOpen, setStartOpen] = useState(false)
  const [endOpen, setEndOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState('')
  const [switching, setSwitching] = useState(false)
  const own = useMachineCommands(venueId, onDispatchChanged)
  // The dashboard's own notes, so an answer that comes after Back is still shown.
  const commands = shared || own
  const waiting = commands.pending.includes(instanceId)
  const linkDown = machine.linkUp === false

  useEffect(() => {
    if (profile !== 'theme_park' || dispatchQueue || !venueId) {
      setFetchedQueue(null)
      return undefined
    }
    let cancelled = false
    const pull = async () => {
      const result = await getDispatchQueue(venueId)
      if (!cancelled && result.data?.queue) setFetchedQueue(result.data.queue)
    }
    pull()
    const timer = setInterval(pull, 2000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [profile, venueId, dispatchQueue])

  const send = async (payload, names = {}) => {
    setBusy(true)
    setWait(payload.type === 'safety-stop' ? 'Sending safety stop…' : 'Sending…')
    await commands.ask(instanceId, payload, { machineName: title, ...names })
    setBusy(false)
    setWait('')
  }

  const finishDispatch = async (work, done, waitText = 'Working…') => {
    setBusy(true)
    setWait(waitText)
    const result = await work()
    setBusy(false)
    setWait('')
    if (result.error) {
      commands.say('dispatch', { severity: 'error', text: result.error })
      return
    }
    commands.say('dispatch', result.data?.machineAsked === false
      ? { severity: 'warning', text: result.data.message }
      : { severity: 'success', text: done })
    onDispatchChanged?.()
  }

  const noun = profile === 'training' ? 'Scenario' : 'Title'
  let switchTip = `Switch the ${noun.toLowerCase()} for this solo run`
  if (!SOLO_TITLE_PROFILES.has(profile)) switchTip = 'Switch Title is for solo runs'
  else if (!solo) switchTip = 'Switch Title is locked during a group session'
  const switchEnabled = SOLO_TITLE_PROFILES.has(profile) && solo

  const dispatchStyle = dispatchMachine ? machineTileStyle(dispatchMachine) : null
  const themePark = profile === 'theme_park'
  const dispatchState = dispatchMachine?.dispatchState || ''
  const idleDeck = themePark && (dispatchState === 'ready' || dispatchState === 'closed')
  const idleGate = idleDeck ? idleGateChecklist(dispatchMachine || {}, machine) : null
  const standbyCoveredByReady = themePark && dispatchState === 'ready' && status.key === 'standby'
  const statusNode = (
    <Stack direction="row" spacing={0.75} alignItems="center" useFlexGap flexWrap="wrap">
      {themePark && dispatchStyle ? (
        <Chip
          size="small"
          label={dispatchStyle.label}
          data-testid="machine-dispatch-badge"
          sx={{
            height: 24,
            fontWeight: 700,
            color: dispatchStyle.pillColor || '#fff',
            bgcolor: dispatchStyle.pillBg || dispatchStyle.bg,
            border: `1px solid ${dispatchStyle.border}`,
          }}
        />
      ) : null}
      {standbyCoveredByReady ? null : (
        <Chip size="small" color={toneColor(status.tone)} label={status.label} data-testid="machine-state-badge" />
      )}
      <Chip size="small" variant="outlined" label={linkHealthLabel(machine, profile)} data-testid="machine-link-health" sx={{ color: '#fff', borderColor: 'rgba(255,255,255,0.35)' }} />
    </Stack>
  )

  const actions = (
    <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
      {themePark && dispatchState && dispatchState !== 'in_cycle' ? (
        <Button
          variant="outlined"
          disabled={busy}
          onClick={() => {
            if (dispatchState === 'closed') {
              finishDispatch(
                () => setMachineDispatchState(venueId, instanceId, { state: 'ready' }),
                'Machine back in service',
                'Returning the machine to service…',
              )
              return
            }
            setCloseOpen(true)
          }}
          data-testid="machine-close-bay"
          sx={{ minHeight: 44, color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
        >
          {dispatchState === 'closed' ? 'Return to Service' : 'Out of Service'}
        </Button>
      ) : null}
      {!linkDown && status.key !== 'safety_stop' && (themePark || status.key === 'operating') ? (
        <Button
          color="error"
          variant="contained"
          disabled={busy}
          onClick={() => setStopOpen(true)}
          data-testid="machine-safety-stop"
          sx={{ minHeight: 44 }}
        >
          Safety Stop
        </Button>
      ) : null}
      {themePark && dispatchMachine?.dispatchState === 'in_cycle' ? (
        <Button
          variant="outlined"
          disabled={busy}
          onClick={() => setEndOpen(true)}
          data-testid="machine-end-cycle"
          sx={{ minHeight: 44, color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
        >
          End Cycle
        </Button>
      ) : null}
      {profile === 'training' && status.key === 'operating' ? (
        <Button
          variant="outlined"
          disabled={busy || waiting}
          onClick={() => send({ type: status.paused ? 'session-resume' : 'session-pause' })}
          data-testid="machine-pause"
          sx={{ minHeight: 44, color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
        >
          {status.paused ? 'Resume' : 'Pause'}
        </Button>
      ) : null}
      {!themePark && status.key === 'operating' ? (
        <Tooltip title={switchTip}>
          <span>
            <Button
              variant="outlined"
              disabled={!switchEnabled || busy || waiting}
              onClick={() => setSwitching(true)}
              data-testid="machine-switch-title"
              sx={{ minHeight: 44, color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
            >
              {`Switch ${noun}`}
            </Button>
          </span>
        </Tooltip>
      ) : null}
      {!themePark && (status.key === 'operating' || (status.key === 'safety_stop' && machine.sessionActive === true)) && !linkDown ? (
        <Button
          variant="outlined"
          disabled={busy || waiting}
          onClick={() => setEndOpen(true)}
          data-testid="machine-end-session"
          sx={{ minHeight: 44, color: '#fff', borderColor: 'rgba(255,255,255,0.4)' }}
        >
          End Session
        </Button>
      ) : null}
      {status.key === 'safety_stop' && !linkDown ? (
        <Button
          color="success"
          variant="contained"
          disabled={busy}
          onClick={() => setStartOpen(true)}
          data-testid="machine-safety-start"
          sx={{ minHeight: 44 }}
        >
          Safety Start
        </Button>
      ) : null}
    </Stack>
  )

  return (
    <PageScaffold
      title={title}
      tone="immersive"
      fill
      titleOnly
      backLabel={backLabel}
      onBack={onBack}
      status={statusNode}
      actions={actions}
    >
      <LoadingOverlay open={busy} message={wait || 'Working…'} />
      <MachineNotes notes={commands.notes} onClose={commands.clear} testId="machine-command-note" />
      {linkDown ? (
        <Alert severity="warning" data-testid="machine-link-down">
          This machine is not connected, so it cannot be stopped from here. Use the stop button on the machine.
        </Alert>
      ) : null}
      <TitleSwitchDialog
        open={switching}
        venueId={venueId}
        currentMediaId={session?.mediaId}
        machineName={title}
        noun={noun}
        onClose={() => setSwitching(false)}
        onPick={(item) => {
          setSwitching(false)
          send({ type: 'session-title', mediaId: item.mediaId }, { titleName: item.name || item.title })
        }}
      />
      <MachineDetail
        venueId={venueId}
        instanceId={instanceId}
        live={live}
        party={themePark ? party : null}
        gate={gate}
        gateBusy={busy}
        dispatchState={dispatchState}
        idleGate={idleGate}
        onOpenInstance={onOpenInstance}
        onReassign={() => finishDispatch(
          () => reassignPartyBay(venueId, party?.entryId, {
            fromInstanceId: instanceId,
            toInstanceId: readyBay?.instanceId,
          }),
          'Rider moved to another machine',
          'Moving the rider…',
        )}
        onDrop={() => finishDispatch(
          () => dropPartyRider(venueId, party?.entryId, { instanceId }),
          'Member dropped',
          'Dropping the rider…',
        )}
      />
      <SafetyStopConfirmDialog
        open={stopOpen}
        targetLabel={title}
        confirming={busy}
        onCancel={() => setStopOpen(false)}
        onConfirm={() => {
          setStopOpen(false)
          send({ type: 'safety-stop' })
        }}
      />
      <Dialog open={closeOpen} onClose={busy ? undefined : () => setCloseOpen(false)} data-testid="machine-close-bay-dialog">
        <DialogTitle>Take this machine out of service?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            The machine stays closed for maintenance or inspection until it is returned to service.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCloseOpen(false)} disabled={busy}>Cancel</Button>
          <Button
            variant="contained"
            disabled={busy}
            data-testid="machine-close-bay-confirm"
            onClick={() => {
              setCloseOpen(false)
              finishDispatch(
                () => setMachineDispatchState(venueId, instanceId, { state: 'closed', closedReason: 'Closed for inspection' }),
                'Machine out of service',
                'Taking the machine out of service…',
              )
            }}
          >
            Out of Service
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={endOpen} onClose={busy ? undefined : () => setEndOpen(false)} data-testid="machine-end-cycle-dialog">
        <DialogTitle>{themePark ? 'End this cycle?' : 'End this session?'}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {themePark
              ? 'End Cycle stops the ride on this machine and moves it to unloading. The rest of the group keeps running.'
              : 'The machine stops the experience and closes the Player\'s session.'}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEndOpen(false)} disabled={busy}>Cancel</Button>
          <Button
            variant="contained"
            disabled={busy}
            data-testid="machine-end-cycle-confirm"
            onClick={() => {
              setEndOpen(false)
              if (themePark) finishDispatch(() => endMachineCycle(venueId, instanceId), 'Cycle ended', 'Ending the cycle…')
              else send({ type: 'session-end' })
            }}
          >
            {themePark ? 'End Cycle' : 'End Session'}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={startOpen} onClose={busy ? undefined : () => setStartOpen(false)} data-testid="machine-safety-start-dialog">
        <DialogTitle>Release the safety stop?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Safety Start clears the latched stop for an authorized operator. The machine stays stopped until the rider is ready.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStartOpen(false)} disabled={busy}>Cancel</Button>
          <Button
            color="success"
            variant="contained"
            disabled={busy}
            data-testid="machine-safety-start-confirm"
            onClick={() => {
              setStartOpen(false)
              send({ type: 'safety-start' })
            }}
          >
            Safety Start
          </Button>
        </DialogActions>
      </Dialog>
    </PageScaffold>
  )
}
