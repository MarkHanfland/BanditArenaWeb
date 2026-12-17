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
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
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
  checkInReservation,
  createCohort,
  createSession,
  getTrainingBoard,
  sendMachineCommand,
} from '../../api/cloud'
import { useVenue } from '../../session/VenueContext'
import {
  cohortOptions,
  eligibilityChip,
  filterTrainees,
  machineLabel,
  mediaOptions,
  rosterStats,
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
  const canOperate = caps.frontDesk || caps.venueAdmin || extractGroupsFromUser(user).includes('bandit-instructor')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [board, setBoard] = useState(null)
  const [busy, setBusy] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedCohort, setSelectedCohort] = useState('')
  const [selectedMedia, setSelectedMedia] = useState('')
  const [newCohortOpen, setNewCohortOpen] = useState(false)
  const [newCohortName, setNewCohortName] = useState('')
  const [stopConfirm, setStopConfirm] = useState(null)

  const load = useCallback(async () => {
    if (!venueId) {
      setBoard(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    const res = await getTrainingBoard(venueId)
    setLoading(false)
    if (res.error) {
      setError(res.error?.message || res.error?.error || 'Could not load the Training Dashboard')
      setBoard(null)
      return
    }
    setBoard(res.data?.board || null)
  }, [venueId])

  useEffect(() => {
    load()
  }, [load, reloadKey])

  const cohorts = useMemo(() => cohortOptions(board), [board])
  const media = useMemo(() => mediaOptions(board), [board])

  useEffect(() => {
    if (!selectedCohort && cohorts[0]?.id) setSelectedCohort(cohorts[0].id)
  }, [cohorts, selectedCohort])

  useEffect(() => {
    if (!selectedMedia && media[0]?.mediaId) setSelectedMedia(media[0].mediaId)
  }, [media, selectedMedia])

  const trainees = useMemo(
    () => filterTrainees(board?.trainees || [], {
      cohortOptionId: selectedCohort || undefined,
      mediaId: selectedMedia || undefined,
    }),
    [board, selectedCohort, selectedMedia],
  )
  const stats = rosterStats({
    ...board,
    stats: {
      ...(board?.stats || {}),
      totalTrainees: trainees.length || board?.stats?.totalTrainees || 0,
      checkedIn: trainees.filter((t) => t.checkedIn || t.runActive || t.paused).length,
      readyToStart: trainees.filter((t) => (t.sessionStatus || sessionStatusChip(t).status) === 'ready').length,
      actionNeeded: trainees.filter((t) => t.eligibility === 'action_needed' || t.eligibility === 'missing').length,
    },
  })

  async function onPrimaryAction(trainee) {
    const action = traineeAction(trainee)
    setBusy(`${action.kind}-${trainee.userId}`)
    setNote('')
    setError('')

    if (action.kind === 'safety_stop') {
      setBusy('')
      setStopConfirm({
        scope: 'machine',
        targetLabel: machineLabel(trainee),
        resourceId: trainee.resourceId,
        userId: trainee.userId,
        displayName: trainee.displayName,
      })
      return
    }

    if (action.kind === 'check_in') {
      if (!trainee.reservationId) {
        setBusy('')
        setError('No reservation to check in for this trainee')
        return
      }
      const res = await checkInReservation(trainee.reservationId, {})
      setBusy('')
      if (res.error) {
        setError(res.error?.message || res.error?.error || 'Check-in failed')
        return
      }
      setNote(`Checked in ${trainee.displayName}`)
      setReloadKey((k) => k + 1)
      return
    }

    if (action.kind === 'start' || action.kind === 'resume') {
      if (!trainee.mediaId && !selectedMedia) {
        setBusy('')
        setError('This seat has no scenario title assigned')
        return
      }
      if (!trainee.resourceId) {
        setBusy('')
        setError('Assign a machine before starting the run')
        return
      }
      const res = await createSession({
        userId: trainee.userId,
        instanceId: trainee.resourceId,
        mediaId: trainee.mediaId || selectedMedia,
        venueId,
        reservationId: trainee.reservationId || undefined,
      })
      setBusy('')
      if (res.error) {
        setError(res.error?.message || res.error?.error || 'Could not start the run')
        return
      }
      setNote(`${action.kind === 'resume' ? 'Resumed' : 'Started'} run for ${trainee.displayName}`)
      setReloadKey((k) => k + 1)
      return
    }

    setBusy('')
    setNote(trainee.eligibilityReason || 'Resolve the trainee profile or waiver first')
  }

  function onInspect(trainee) {
    setNote(`${trainee.displayName} · ${machineLabel(trainee)} · ${trainee.scenario || '—'}`)
  }

  async function onCreateCohort() {
    const name = newCohortName.trim()
    if (!name) return
    setBusy('new-cohort')
    setError('')
    const res = await createCohort({ name, venueId })
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error?.error || 'Could not create cohort')
      return
    }
    setNewCohortOpen(false)
    setNewCohortName('')
    setNote(`Created cohort ${name}`)
    setReloadKey((k) => k + 1)
  }

  const orgLine = venue
    ? `${venue.name || venueId}: today's cohort blocks.`
    : 'Training dashboard for today\'s cohort blocks.'

  return (
    <PageScaffold title="Training Dashboard" description={orgLine}>
      {error ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert> : null}
      {note ? <Alert severity="info" sx={{ mb: 2 }} onClose={() => setNote('')}>{note}</Alert> : null}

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
              data-testid="training-stop-all"
            >
              Stop All Machines
            </Button>
          ) : null}
          {canOperate ? (
            <Button
              data-testid="training-new-cohort"
              variant="contained"
              startIcon={<AddIcon />}
              disabled={!venueId}
              onClick={() => setNewCohortOpen(true)}
            >
              New Cohort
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
          <InputLabel id="training-media-label">Cohort Media</InputLabel>
          <Select
            labelId="training-media-label"
            label="Cohort Media"
            value={selectedMedia || ''}
            onChange={(e) => setSelectedMedia(e.target.value)}
          >
            {media.map((m) => (
              <MenuItem key={m.mediaId} value={m.mediaId}>{m.label || m.title}</MenuItem>
            ))}
            {!media.length ? <MenuItem value="" disabled>No media staged</MenuItem> : null}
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
              value={stats.checkedInLabel}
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
              overflow: 'hidden',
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
                          <Button
                            size="small"
                            variant={action.variant}
                            color={action.color}
                            disabled={!canOperate || busy === `${action.kind}-${trainee.userId}`}
                            onClick={() => onPrimaryAction(trainee)}
                          >
                            {action.label}
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="primary"
                            onClick={() => onInspect(trainee)}
                          >
                            Inspect
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {!trainees.length ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Typography color="text.secondary" sx={{ py: 1.5 }}>
                        No trainees on today&apos;s cohort blocks.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </Box>
        </>
      )}

      <Dialog open={newCohortOpen} onClose={() => setNewCohortOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>New Cohort</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label="Cohort name"
            value={newCohortName}
            onChange={(e) => setNewCohortName(e.target.value)}
            data-testid="training-new-cohort-name"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewCohortOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!newCohortName.trim() || busy === 'new-cohort'}
            onClick={onCreateCohort}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>

      <SafetyStopConfirmDialog
        open={Boolean(stopConfirm)}
        scope={stopConfirm?.scope || 'machine'}
        targetLabel={stopConfirm?.targetLabel || ''}
        confirming={busy === 'stop-all' || busy === `safety_stop-${stopConfirm?.userId || ''}`}
        onCancel={() => setStopConfirm(null)}
        onConfirm={async () => {
          const pending = stopConfirm
          setStopConfirm(null)
          if (!pending) return
          if (pending.scope === 'all') {
            setBusy('stop-all')
            for (const t of trainees) {
              if (t.resourceId) await sendMachineCommand(venueId, t.resourceId, { type: 'safety-stop' })
            }
            setBusy('')
            setNote('Stop sent to assigned machines')
            setReloadKey((k) => k + 1)
            return
          }
          setBusy(`safety_stop-${pending.userId}`)
          const res = await sendMachineCommand(venueId, pending.resourceId, { type: 'safety-stop' })
          setBusy('')
          if (res.error) {
            setError(res.error?.message || res.error?.error || 'Stop failed')
            return
          }
          setNote(`Safety Stop sent to ${pending.targetLabel || pending.displayName}`)
          setReloadKey((k) => k + 1)
        }}
      />
    </PageScaffold>
  )
}
