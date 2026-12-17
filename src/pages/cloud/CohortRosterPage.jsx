import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import GroupsIcon from '@mui/icons-material/Groups'
import HowToRegIcon from '@mui/icons-material/HowToReg'
import StopIcon from '@mui/icons-material/Stop'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import PageScaffold from '../../components/shared/PageScaffold'
import SafetyStopConfirmDialog from '../../components/shared/SafetyStopConfirmDialog'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities, extractGroupsFromUser } from '../../auth/rolePermissions'
import {
  checkInCohortSeat,
  checkInReservation,
  getTrainingBoard,
} from '../../api/cloud'
import { MachineNotes, useMachineCommands } from '../../session/useMachineCommands'
import { useMachineLive } from '../../session/useMachineLive'
import { useVenue } from '../../session/VenueContext'
import CohortManager from './CohortManager'
import MachineViewFrame from './machine/MachineViewFrame'
import {
  cohortOptions,
  eligibilityChip,
  filterTrainees,
  machineLabel,
  mediaLabel,
  mediaOptions,
  statsOf,
  sessionStatusChip,
  traineeAction,
  traineeSubtitle,
} from './cohortRoster'

function StatCard({ label, value, icon, testId, accent }) {
  return (
    <Box
      data-testid={testId}
      sx={{
        flex: '1 1 150px',
        minWidth: 140,
        px: 2,
        py: 1.5,
        borderRadius: 1.5,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'rgba(255,255,255,0.03)',
      }}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
        <Box sx={{ color: accent || 'primary.main', display: 'flex' }}>{icon}</Box>
        <Typography variant="caption" color="text.secondary">{label}</Typography>
      </Stack>
      <Typography variant="h4" sx={{ fontWeight: 700, lineHeight: 1.15, color: '#fff' }}>
        {value}
      </Typography>
    </Box>
  )
}

function StatusPill({ chip }) {
  return (
    <Chip
      size="small"
      label={chip.label}
      sx={{
        fontWeight: 600,
        ...chip.sx,
      }}
    />
  )
}

export default function CohortRosterPage() {
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const venue = venueCtx?.venue
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  // The Front Desk checks trainees in and runs the machines. The roster belongs to its managers.
  const canManage = caps.venueAdmin || extractGroupsFromUser(user).includes('bandit-instructor')
  const canOperate = caps.frontDesk || canManage
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [note, setNote] = useState(null)
  const [board, setBoard] = useState(null)
  const [busy, setBusy] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedCohort, setSelectedCohort] = useState('')
  const [selectedMedia, setSelectedMedia] = useState('')
  const [managing, setManaging] = useState(false)
  const [stopConfirm, setStopConfirm] = useState(null)
  const [releaseConfirm, setReleaseConfirm] = useState(null)
  const [viewing, setViewing] = useState(null)
  const live = useMachineLive(venueId, viewing?.resourceId)
  const commands = useMachineCommands(venueId, () => setReloadKey((k) => k + 1))

  const load = useCallback(async () => {
    if (!venueId) {
      setBoard(null)
      setLoading(false)
      return
    }
    setLoading(true)
    const res = await getTrainingBoard(venueId)
    setLoading(false)
    if (res.error) {
      // The last roster stays on screen, so a stop is still one tap away.
      setLoadError(`The Training Dashboard could not be refreshed. ${res.error}`)
      return
    }
    setLoadError('')
    setBoard(res.data?.board || null)
  }, [venueId])

  useEffect(() => {
    load()
  }, [load, reloadKey])

  // Runs start and end on the machines while the Instructor watches.
  useEffect(() => {
    const timer = setInterval(load, 10_000)
    return () => clearInterval(timer)
  }, [load])

  const cohorts = useMemo(() => cohortOptions(board), [board])
  const media = useMemo(() => mediaOptions(board), [board])

  useEffect(() => {
    if (!selectedCohort && cohorts[0]?.id) setSelectedCohort(cohorts[0].id)
  }, [cohorts, selectedCohort])

  const trainees = useMemo(
    () => filterTrainees(board?.trainees || [], {
      cohortOptionId: selectedCohort || undefined,
      mediaId: selectedMedia || undefined,
    }),
    [board, selectedCohort, selectedMedia],
  )
  const stats = statsOf(trainees)

  const send = (trainee, payload, names = {}) => commands.ask(trainee.resourceId, payload, {
    machineName: machineLabel(trainee), playerName: trainee.displayName, ...names,
  })

  async function checkIn(trainee) {
    if (!trainee.reservationId) {
      setNote({ severity: 'error', text: 'No reservation to check in for this trainee' })
      return
    }
    setBusy(`check_in-${trainee.userId}`)
    const res = canManage
      ? await checkInCohortSeat(trainee.cohortId, trainee.reservationId)
      : await checkInReservation(trainee.reservationId)
    setBusy('')
    setNote(res.error
      ? { severity: 'error', text: res.error }
      : { severity: 'success', text: `Checked in ${trainee.displayName}` })
    setReloadKey((k) => k + 1)
  }

  function resolve(trainee) {
    if (caps.frontDesk) {
      window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: 'users' }))
      return
    }
    setNote({
      severity: 'warning',
      text: `${trainee.displayName}: ${trainee.eligibilityReason || 'Action needed'}. Ask the Front Desk to fix this in Enrollment / Check-In.`,
    })
  }

  function onPrimaryAction(trainee, action) {
    setNote(null)
    switch (action.kind) {
      case 'safety_stop': return setStopConfirm({ scope: 'machine', targetLabel: machineLabel(trainee), trainee })
      case 'safety_start': return setReleaseConfirm(trainee)
      case 'resume': return send(trainee, { type: 'session-resume' })
      case 'check_in': return checkIn(trainee)
      case 'start': return send(trainee, {
        type: 'session-start', reservationId: trainee.reservationId, ...(trainee.mediaId ? { mediaId: trainee.mediaId } : {}),
      })
      default: return resolve(trainee)
    }
  }

  async function stopAll() {
    setBusy('stop-all')
    await commands.stopAll()
    setBusy('')
  }

  if (viewing) {
    return (
      <MachineViewFrame
        title={machineLabel(viewing)}
        backLabel="Training Dashboard"
        onBack={() => setViewing(null)}
        venueId={venueId}
        instanceId={viewing.resourceId}
        live={live}
        commands={commands}
      />
    )
  }

  const orgLine = venue
    ? `${venue.name || venueId}: today's cohort blocks.`
    : 'Training dashboard for today\'s cohort blocks.'

  return (
    <PageScaffold title="Training Dashboard" description={orgLine}>
      <Stack spacing={1} sx={{ mb: loadError || note || commands.notes.length ? 2 : 0 }}>
        {loadError ? <Alert severity="error" data-testid="training-load-error">{loadError}</Alert> : null}
        {note ? <Alert severity={note.severity} data-testid="training-note" onClose={() => setNote(null)}>{note.text}</Alert> : null}
        <MachineNotes notes={commands.notes} onClose={commands.clear} testId="training-command-note" />
      </Stack>

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        alignItems={{ md: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 2 }}
        flexWrap="wrap"
        useFlexGap
      >
        <Box sx={{ flex: 1 }} />
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {canOperate ? (
            <Button
              color="error"
              variant="contained"
              startIcon={<StopIcon />}
              disabled={!venueId || busy === 'stop-all'}
              onClick={() => setStopConfirm({ scope: 'all' })}
              sx={{ minHeight: 44 }}
              data-testid="training-stop-all"
            >
              Stop All Machines
            </Button>
          ) : null}
          {canManage ? (
            <Button
              data-testid="training-new-cohort"
              variant="contained"
              startIcon={<GroupsIcon />}
              disabled={!venueId}
              onClick={() => setManaging(true)}
              sx={{ minHeight: 44 }}
            >
              Manage Cohorts
            </Button>
          ) : null}
        </Stack>
      </Stack>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2.5 }} useFlexGap>
        <FormControl size="small" sx={{ minWidth: 260 }} data-testid="training-cohort-select">
          <InputLabel id="training-cohort-label">Cohort</InputLabel>
          <Select
            labelId="training-cohort-label"
            label="Cohort"
            value={selectedCohort || ''}
            onChange={(e) => setSelectedCohort(e.target.value)}
          >
            {cohorts.map((c) => (
              <MenuItem key={c.id} value={c.id}>{c.label || c.name}</MenuItem>
            ))}
            {!cohorts.length ? <MenuItem value="" disabled>No cohorts today</MenuItem> : null}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 320 }} data-testid="training-media-select">
          <InputLabel id="training-media-label" shrink>Cohort Media</InputLabel>
          <Select
            labelId="training-media-label"
            label="Cohort Media"
            notched
            displayEmpty
            value={selectedMedia || ''}
            onChange={(e) => setSelectedMedia(e.target.value)}
          >
            <MenuItem value="">Every title</MenuItem>
            {media.map((m) => (
              <MenuItem key={m.mediaId} value={m.mediaId}>{mediaLabel(m)}</MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>

      {loading && !board ? (
        <CircularProgress size={28} />
      ) : (
        <>
          <Stack direction="row" spacing={1.5} sx={{ mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
            <StatCard
              testId="cr-stat-total"
              label="Total Trainees"
              value={stats.totalTrainees}
              icon={<GroupsIcon fontSize="small" />}
            />
            <StatCard
              testId="cr-stat-checked"
              label="Checked In"
              value={stats.checkedIn}
              accent="#4caf50"
              icon={<HowToRegIcon fontSize="small" />}
            />
            <StatCard
              testId="cr-stat-ready"
              label="Ready to Start"
              value={stats.readyToStart}
              accent="#4caf50"
              icon={<CheckCircleOutlineIcon fontSize="small" />}
            />
            <StatCard
              testId="cr-stat-action"
              label="Action Needed"
              value={stats.actionNeeded}
              accent="#f0a202"
              icon={<WarningAmberIcon fontSize="small" />}
            />
          </Stack>

          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, letterSpacing: 0.2 }}>
            Trainee Roster
          </Typography>
          <Box
            sx={{
              borderRadius: 1.5,
              border: '1px solid',
              borderColor: 'divider',
              overflowX: 'auto',
              bgcolor: 'rgba(255,255,255,0.02)',
            }}
          >
            <Table size="small" data-testid="cohort-roster-list">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ color: 'text.secondary', fontWeight: 700 }}>Trainee</TableCell>
                  <TableCell sx={{ color: 'text.secondary', fontWeight: 700 }}>Assigned Machine</TableCell>
                  <TableCell sx={{ color: 'text.secondary', fontWeight: 700 }}>Eligibility & Check-In Status</TableCell>
                  <TableCell sx={{ color: 'text.secondary', fontWeight: 700 }}>Session Status</TableCell>
                  <TableCell align="right" sx={{ color: 'text.secondary', fontWeight: 700 }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {trainees.map((trainee) => {
                  const elig = eligibilityChip(trainee)
                  const session = sessionStatusChip(trainee)
                  const action = traineeAction(trainee)
                  return (
                    <TableRow
                      key={`${trainee.blockId}-${trainee.userId}-${trainee.resourceId || 'none'}`}
                      data-testid={`cr-trainee-${trainee.userId}`}
                      hover
                    >
                      <TableCell>
                        <Stack direction="row" spacing={1.25} alignItems="center">
                          <Avatar
                            src={trainee.avatarUrl || undefined}
                            sx={{ width: 36, height: 36, bgcolor: 'rgba(77,182,196,0.25)', fontSize: 14 }}
                          >
                            {(trainee.displayName || '?').slice(0, 1)}
                          </Avatar>
                          <Box>
                            <Typography sx={{ fontWeight: 700, lineHeight: 1.2 }}>{trainee.displayName}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {traineeSubtitle(trainee)}
                            </Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{machineLabel(trainee)}</Typography>
                      </TableCell>
                      <TableCell>
                        <StatusPill chip={elig} />
                      </TableCell>
                      <TableCell>
                        <StatusPill chip={session} />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap" useFlexGap>
                          {action ? (
                            <Button
                              size="small"
                              variant={action.variant}
                              color={action.color}
                              sx={{ minHeight: 44 }}
                              disabled={!canOperate || busy === `${action.kind}-${trainee.userId}`
                                || (action.kind !== 'safety_stop' && commands.pending.includes(trainee.resourceId))}
                              onClick={() => onPrimaryAction(trainee, action)}
                              data-testid={`cr-action-${trainee.userId}`}
                            >
                              {action.label}
                            </Button>
                          ) : null}
                          {trainee.sessionStatus === 'in_run' ? (
                            <Button
                              size="small"
                              variant="outlined"
                              sx={{ minHeight: 44 }}
                              disabled={!canOperate || commands.pending.includes(trainee.resourceId)}
                              onClick={() => send(trainee, { type: 'session-pause' })}
                              data-testid={`cr-pause-${trainee.userId}`}
                            >
                              Pause
                            </Button>
                          ) : null}
                          {caps.venueAdmin && trainee.resourceId ? (
                            <Button
                              size="small"
                              variant="outlined"
                              sx={{ minHeight: 44 }}
                              onClick={() => setViewing(trainee)}
                              data-testid={`cr-inspect-${trainee.userId}`}
                            >
                              Inspect
                            </Button>
                          ) : null}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {!trainees.length ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Typography color="text.secondary" sx={{ py: 1.5 }}>
                        {board?.trainees?.length ? 'No trainee in this class uses that title.' : 'No trainees on today\'s cohort blocks.'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </Box>
        </>
      )}

      {managing ? (
        <CohortManager
          venueId={venueId}
          initialId={selectedCohort.split(':')[0]}
          onClose={() => setManaging(false)}
          onChanged={() => setReloadKey((k) => k + 1)}
        />
      ) : null}

      <SafetyStopConfirmDialog
        open={Boolean(stopConfirm)}
        scope={stopConfirm?.scope || 'machine'}
        targetLabel={stopConfirm?.targetLabel || ''}
        confirming={busy === 'stop-all'}
        onCancel={() => setStopConfirm(null)}
        onConfirm={async () => {
          const pending = stopConfirm
          setStopConfirm(null)
          if (!pending) return
          if (pending.scope === 'all') {
            await stopAll()
            return
          }
          await send(pending.trainee, { type: 'safety-stop' })
        }}
      />
      <Dialog open={Boolean(releaseConfirm)} onClose={() => setReleaseConfirm(null)} aria-labelledby="training-release-title">
        <DialogTitle id="training-release-title">Release the safety stop?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            The machine can move again once the stop is released. Check in person that the trainee is safe and the deck is clear first.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReleaseConfirm(null)} sx={{ minHeight: 44 }}>Cancel</Button>
          <Button
            color="success"
            variant="contained"
            sx={{ minHeight: 44 }}
            data-testid="training-release-confirm"
            onClick={() => {
              const trainee = releaseConfirm
              setReleaseConfirm(null)
              send(trainee, { type: 'safety-start' })
            }}
          >
            Release stop
          </Button>
        </DialogActions>
      </Dialog>
    </PageScaffold>
  )
}
