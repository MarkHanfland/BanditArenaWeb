import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner'
import StopIcon from '@mui/icons-material/Stop'
import DevicesIcon from '@mui/icons-material/Devices'
import DirectionsRunIcon from '@mui/icons-material/DirectionsRun'
import EventAvailableIcon from '@mui/icons-material/EventAvailable'
import GroupsIcon from '@mui/icons-material/Groups'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import LoadingOverlay from '../../components/shared/LoadingOverlay'
import PageScaffold from '../../components/shared/PageScaffold'
import SafetyStopConfirmDialog from '../../components/shared/SafetyStopConfirmDialog'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import {
  checkInReservation,
  createSession,
  getVenue,
  getVenueAvailability,
  listIncidents,
  listMedia,
  listVenueMediaLibrary,
  listPlayGroups,
  listSessions,
  listUsers,
  redeemSessionPass,
  sendMachineCommand,
  getMachineLive,
} from '../../api/cloud'
import { getAuthInfo, getConfig, startSession } from '../../api/device'
import { bootstrapMediaForLocalSim } from '../../session/localSimBootstrap'
import { useVenue } from '../../session/VenueContext'
import { treadmillStateInfo } from '../../device/treadmillState'
import {
  buildVenueBoard,
  canStartSession,
  cardPresentation,
  commandLabel,
  formatClock,
  formatTurnoverLabel,
  healthLabel,
  hoursLine,
  machineLiveStatus,
  serviceActions,
  serviceLabel,
  stopNeedsConfirm,
  venueCalendarDate,
  venueZoneLabel,
} from './venueDashboard'
import PassScanDialog from './PassScanDialog'
import LiveQueuePage from './LiveQueuePage'
import MachineViewFrame from './machine/MachineViewFrame'
import { formatNotReady, isPassCode, passFailureMessage, passPayload, playReadinessText } from './frontDesk'

const SERVICE_ACTION_LABEL = {
  'service-start': 'Start',
  'service-stop': 'Stop',
  'service-restart': 'Restart',
}

const STATUS_PILL = {
  success: { bg: 'rgba(45, 106, 79, 0.55)', color: '#9BE7C4', border: 'rgba(45, 106, 79, 0.9)' },
  error: { bg: 'rgba(100, 30, 30, 0.55)', color: '#FFB4B4', border: 'rgba(100, 30, 30, 0.9)' },
  warning: { bg: 'rgba(122, 77, 5, 0.55)', color: '#FFD59A', border: 'rgba(122, 77, 5, 0.9)' },
  info: { bg: 'rgba(30, 110, 120, 0.45)', color: '#9EE7F0', border: 'rgba(77, 182, 196, 0.7)' },
  default: { bg: 'rgba(255,255,255,0.06)', color: '#cfd8dc', border: 'rgba(255,255,255,0.12)' },
}

function venueTurnoverSeconds(venue) {
  const seconds = Number(venue?.turnoverTargetSeconds)
  if (venue?.turnoverTargetSeconds != null && venue.turnoverTargetSeconds !== ''
    && Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds)
  }
  const minutes = Number(venue?.turnoverMinutes)
  if (venue?.turnoverMinutes != null && venue.turnoverMinutes !== ''
    && Number.isFinite(minutes) && minutes >= 0) {
    return Math.round(minutes * 60)
  }
  return 5 * 60
}

function openMenu(id) {
  window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: id }))
}

function SummaryCard({ icon, label, value, children, testId, onClick, active = false }) {
  return (
    <Box
      data-testid={testId}
      onClick={onClick}
      sx={{
        p: 2,
        borderRadius: 2,
        border: '1px solid',
        borderColor: active ? 'primary.light' : 'divider',
        bgcolor: 'background.paper',
        minHeight: 128,
        textAlign: 'left',
        cursor: onClick ? 'pointer' : 'default',
        width: '100%',
        color: 'inherit',
      }}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <Box sx={{ color: 'primary.light', display: 'flex' }}>{icon}</Box>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
          {label}
        </Typography>
      </Stack>
      <Typography variant="h4" sx={{ fontWeight: 800, lineHeight: 1.15, mb: 1 }}>
        {value}
      </Typography>
      {children}
    </Box>
  )
}

function StatusPill({ tone = 'default', label, testId }) {
  const style = STATUS_PILL[tone] || STATUS_PILL.default
  return (
    <Chip
      size="small"
      label={label}
      data-testid={testId}
      sx={{
        fontWeight: 700,
        bgcolor: style.bg,
        color: style.color,
        border: `1px solid ${style.border}`,
      }}
    />
  )
}

function Dot({ tone }) {
  const color = tone === 'success'
    ? '#2ecc71'
    : tone === 'error'
      ? '#e5534b'
      : tone === 'warning'
        ? '#f2c94c'
        : '#4db6c4'
  return (
    <Box
      sx={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        bgcolor: color,
        boxShadow: `0 0 8px ${color}`,
        flexShrink: 0,
      }}
    />
  )
}

export default function VenueDashboardPage() {
  const venueCtx = useVenue()
  if (venueCtx?.venue?.policyProfile === 'theme_park') return <LiveQueuePage />
  return <VenueOperationsBoard />
}

function VenueOperationsBoard() {
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  const canStop = caps.runsMachines
  const atDesk = caps.frontDesk
  const canControl = caps.venueAdmin
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [bookNote, setBookNote] = useState('')
  const [board, setBoard] = useState(null)
  const [liveById, setLiveById] = useState({})
  const [zone, setZone] = useState('')
  const [hours, setHours] = useState('')
  const [commandNote, setCommandNote] = useState('')
  const [stopping, setStopping] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [live, setLive] = useState(null)
  const [pingDraft, setPingDraft] = useState('10')
  const [reloadKey, setReloadKey] = useState(0)
  const [starting, setStarting] = useState('')
  const [sessionStarting, setSessionStarting] = useState('')
  const [startConfirmId, setStartConfirmId] = useState('')
  const [safetyStopConfirmId, setSafetyStopConfirmId] = useState('')
  const [stopAllConfirmOpen, setStopAllConfirmOpen] = useState(false)
  const [stoppingAll, setStoppingAll] = useState(false)
  const [serviceBusy, setServiceBusy] = useState('')
  const [stopConfirm, setStopConfirm] = useState(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [scanNote, setScanNote] = useState('')
  const [alertKey, setAlertKey] = useState('')
  const [clockNow, setClockNow] = useState(() => Date.now())
  const [checkingIn, setCheckingIn] = useState('')

  const load = useCallback(async () => {
    if (venueCtx && venueCtx.ready === false) return
    if (!venueId) {
      setBoard(null)
      setLoading(false)
      return
    }
    setLoading(true)
    const detail = await getVenue(venueId)
    if (detail.error) {
      setError(detail.error)
      setLoading(false)
      return
    }
    const venue = detail.data?.venue || {}
    const timeZone = venue.timezone || 'America/Chicago'
    const now = new Date()
    const date = venueCalendarDate(now, timeZone)
    const [availability, people, played, reports, groups, titles] = await Promise.all([
      getVenueAvailability(venueId, date),
      atDesk ? listUsers() : Promise.resolve({ data: null }),
      canControl ? listSessions({ venueId, limit: 100 }) : Promise.resolve({ data: null }),
      canControl ? listIncidents({ venueId }) : Promise.resolve({ data: null }),
      atDesk ? listPlayGroups() : Promise.resolve({ data: null }),
      canControl ? listMedia() : listVenueMediaLibrary(venueId),
    ])
    const users = people.data?.users || []
    const machines = venue.machines || availability.data?.machines || []
    setLiveById(Object.fromEntries(machines.map((machine) => [machine.instanceId, machine])))
    setBoard(buildVenueBoard({
      machines,
      reservations: availability.data?.reservations || [],
      sessions: (played.data?.sessions || []).filter((session) => !session.venueId || session.venueId === venueId),
      users,
      incidents: reports.data?.incidents || [],
      playGroups: groups.error ? [] : (groups.data?.playGroups || groups.data?.groups || []),
      media: titles.data?.media || titles.data?.titles || [],
      now,
      timeZone,
      turnoverTargetSeconds: venueTurnoverSeconds(venue),
      holdMinutes: Number(venue.holdMinutes) > 0 ? Number(venue.holdMinutes) : 10,
    }))
    setZone(venueZoneLabel(timeZone, now))
    setHours(availability.error ? '' : hoursLine(availability.data, timeZone))
    setBookNote(availability.error ? "Today's book could not be loaded. The machines are still listed." : '')
    setError('')
    setLoading(false)
  }, [atDesk, canControl, venueCtx, venueId])

  useEffect(() => {
    load()
  }, [load, reloadKey])

  useEffect(() => {
    const timer = setInterval(() => setReloadKey((value) => value + 1), 5000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setClockNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const checkInArrival = async (slotId) => {
    setCheckingIn(slotId)
    const result = await checkInReservation(slotId)
    setCheckingIn('')
    setCommandNote(result.error || 'Checked in. Eligible to play once the gate is clear.')
    if (!result.error) setReloadKey((value) => value + 1)
  }

  const remoteStop = async (instanceId) => {
    setSafetyStopConfirmId('')
    setStopping(instanceId)
    setCommandNote('')
    const result = await sendMachineCommand(venueId, instanceId, { type: 'safety-stop' })
    setStopping('')
    setCommandNote(result.error || 'Safety stop sent. The machine applies it on its next ping.')
    if (!result.error) setReloadKey((value) => value + 1)
  }

  const startPlayerSession = async (card) => {
    setSessionStarting(card.instanceId)
    setCommandNote('')
    const [auth, config] = await Promise.all([getAuthInfo(), getConfig()])
    const bootstrap = bootstrapMediaForLocalSim({ mediaId: card.mediaId }, config.data?.profile, card.mediaId)
    if (bootstrap && auth.data?.deviceId && card.instanceId === auth.data.deviceId) {
      const started = await startSession({
        userId: card.playerUserId,
        displayName: card.playerName || card.playerUserId,
        mediaId: card.mediaId,
        testMedia: true,
        simulationMode: bootstrap.simulationMode,
        deterministicConfig: bootstrap.deterministicConfig,
        capabilities: bootstrap.capabilities,
      })
      setSessionStarting('')
      if (started.error) {
        setCommandNote(started.error)
        return
      }
      setCommandNote(`Session started for ${card.playerName || 'the player'} on ${card.displayName}`)
      setReloadKey((value) => value + 1)
      if (canControl) setSelectedId(card.instanceId)
      return
    }
    const result = await createSession({
      userId: card.playerUserId,
      instanceId: card.instanceId,
      mediaId: card.mediaId || undefined,
      venueId,
      reservationId: card.reservationId || undefined,
    })
    setSessionStarting('')
    if (result.error) {
      const message = result.error?.message || result.error?.error || result.error
      setCommandNote(typeof message === 'string' ? message : 'Could not start the session')
      return
    }
    setCommandNote(`Session started for ${card.playerName || 'the player'} on ${card.displayName}`)
    setReloadKey((value) => value + 1)
    if (canControl) setSelectedId(card.instanceId)
  }

  const remoteStart = async (instanceId) => {
    setStartConfirmId('')
    setStarting(instanceId)
    setCommandNote('')
    const result = await sendMachineCommand(venueId, instanceId, { type: 'safety-start' })
    setStarting('')
    setCommandNote(result.error || 'Safety start sent. The machine releases the stop on its next ping.')
    if (!result.error) setReloadKey((value) => value + 1)
  }

  const stopAllMachines = async () => {
    setStopAllConfirmOpen(false)
    const targets = (board?.cards || [])
      .map((card) => {
        const liveMachine = liveById[card.instanceId] || {}
        const status = machineLiveStatus(card, liveMachine, new Date())
        return status.remoteStopAvailable || status.key === 'operating' ? card.instanceId : null
      })
      .filter(Boolean)
    if (!targets.length) {
      setCommandNote('No machines are operating for a remote stop.')
      return
    }
    setStoppingAll(true)
    setCommandNote('')
    const results = await Promise.all(targets.map((id) => sendMachineCommand(venueId, id, { type: 'safety-stop' })))
    setStoppingAll(false)
    const failed = results.filter((result) => result.error).length
    setCommandNote(failed
      ? `Stop All sent with ${failed} failure${failed === 1 ? '' : 's'}.`
      : `Safety stop sent to ${targets.length} machine${targets.length === 1 ? '' : 's'}.`)
    setReloadKey((value) => value + 1)
  }

  const checkInByPass = async (raw) => {
    const payload = passPayload(raw)
    setScanOpen(false)
    if (!payload) return
    if (!isPassCode(payload)) {
      setScanNote('That code is not a Bandit session pass. Ask the Player to open their pass.')
      return
    }
    setCheckingIn('pass')
    const result = await redeemSessionPass(payload)
    setCheckingIn('')
    if (result.error) {
      setScanNote(passFailureMessage(result.code))
      return
    }
    const body = result.data || {}
    const name = body.player?.displayName || body.player?.userId || 'Player'
    const waiverNeeded = body.waiver?.current === false || /waiver|guardian/i.test(body.failureMessage || '')
    setScanNote(body.eligible === false || waiverNeeded || body.badge === 'Action Needed'
      ? `${name} · Checked in · ${playReadinessText(body) || `Action Needed: ${formatNotReady(body.failureMessage)}`}`
      : `${name} · Checked in · Eligible to Play`)
    setReloadKey((value) => value + 1)
  }

  useEffect(() => {
    if (!selectedId || !venueId) {
      setLive(null)
      return undefined
    }
    let cancelled = false
    const pull = async () => {
      const result = await getMachineLive(venueId, selectedId)
      if (!cancelled && result.data) setLive(result.data)
    }
    pull()
    const timer = setInterval(pull, 1000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [selectedId, venueId])

  useEffect(() => {
    const instanceId = board?.cards?.[0]?.instanceId
    if (!instanceId || !canControl) return undefined
    const openPending = () => {
      let pending = false
      try {
        pending = window.sessionStorage.getItem('bandit.pendingMachineView') === '1'
      } catch {
        pending = false
      }
      if (!pending) return
      try {
        window.sessionStorage.removeItem('bandit.pendingMachineView')
      } catch {
        // The view still opens.
      }
      setSelectedId(instanceId)
    }
    openPending()
    window.addEventListener('bandit:session-started', openPending)
    return () => window.removeEventListener('bandit:session-started', openPending)
  }, [board, canControl])

  const summary = board?.summary
  const hoursDescription = useMemo(() => {
    if (!hours && !zone) return 'Every Bandit at this venue, who is on it, and whether its cloud link is up.'
    if (hours && zone) return `${hours}. Times are ${zone}.`
    return hours || `Times are ${zone}.`
  }, [hours, zone])

  const headerActions = (
    <>
      {atDesk ? (
        <Button
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={() => openMenu('reservations')}
          sx={{ minHeight: 44 }}
          data-testid="venue-new-walk-in"
        >
          New Walk-in
        </Button>
      ) : null}
      {atDesk ? (
        <Button
          variant="outlined"
          startIcon={<QrCodeScannerIcon />}
          onClick={() => setScanOpen(true)}
          sx={{ minHeight: 44 }}
          data-testid="venue-scan-pass"
        >
          Scan Pass
        </Button>
      ) : null}
      {canStop ? (
        <Button
          color="error"
          variant="outlined"
          startIcon={<StopIcon />}
          disabled={stoppingAll || !board?.cards?.length}
          onClick={() => setStopAllConfirmOpen(true)}
          sx={{ minHeight: 44, fontWeight: 700 }}
          data-testid="venue-stop-all"
        >
          Stop All Machines
        </Button>
      ) : null}
    </>
  )

  if (selectedId) {
    return (
      <MachineViewFrame
        title={board?.cards?.find((card) => card.instanceId === selectedId)?.displayName || 'Machine'}
        backLabel="Venue Dashboard"
        onBack={() => setSelectedId('')}
        venueId={venueId}
        instanceId={selectedId}
        live={live}
        onOpenInstance={setSelectedId}
      />
    )
  }

  return (
    <PageScaffold
      title="Venue Dashboard"
      description={hoursDescription}
      actions={headerActions}
      tone="immersive"
    >
      <LoadingOverlay
        open={(loading && !board) || Boolean(stopping || starting || sessionStarting || checkingIn) || stoppingAll}
        message={
          stoppingAll ? 'Stopping machines…'
            : stopping ? 'Sending safety stop…'
              : starting ? 'Sending safety start…'
                : sessionStarting ? 'Starting the session…'
                  : checkingIn ? 'Checking in…'
                    : 'Loading the venue…'
        }
      />
      <Stack spacing={2.5} data-testid="venue-dashboard">
        {error ? <Alert severity="error">{error}</Alert> : null}
        {bookNote ? <Alert severity="warning">{bookNote}</Alert> : null}
        {commandNote ? <Alert severity="info" data-testid="venue-command-note">{commandNote}</Alert> : null}
        {scanNote ? <Alert severity="info" data-testid="venue-scan-note" onClose={() => setScanNote('')}>{scanNote}</Alert> : null}

        {board ? (
          <>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', xl: 'repeat(5, 1fr)' },
                gap: 1.5,
              }}
            >
              <SummaryCard
                testId="venue-stat-sessions"
                icon={<DirectionsRunIcon fontSize="small" />}
                label="In a Session"
                value={`${summary?.sessions?.inSession ?? 0}`}
              >
                <Typography variant="body2" color="text.secondary">
                  Machines with a player session open
                </Typography>
              </SummaryCard>

              <SummaryCard
                testId="venue-stat-fleet"
                icon={<DevicesIcon fontSize="small" />}
                label="Fleet Status"
                value={`${summary?.fleet?.online ?? board.machineCount} Online`}
              >
                <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
                  {(summary?.fleet?.operating || 0) > 0 ? (
                    <StatusPill tone="success" label={`${summary.fleet.operating} OPERATING`} />
                  ) : null}
                  {(summary?.fleet?.safetyStops || 0) > 0 ? (
                    <StatusPill tone="error" label={`${summary.fleet.safetyStops} SAFETY_STOP`} />
                  ) : null}
                  {(summary?.fleet?.linkDown || 0) > 0 ? (
                    <StatusPill tone="warning" label={`${summary.fleet.linkDown} Link down`} />
                  ) : null}
                  {!summary?.fleet?.operating && !summary?.fleet?.safetyStops && !summary?.fleet?.linkDown ? (
                    <Typography variant="body2" color="text.secondary">{board.machineCount} machines</Typography>
                  ) : null}
                </Stack>
                <Typography
                  variant="body2"
                  data-testid="venue-turnover"
                  sx={{
                    mt: 1,
                    color: summary?.turnover?.averageSeconds != null
                      && summary.turnover.averageSeconds > summary.turnover.targetSeconds
                      ? '#FFD59A'
                      : 'text.secondary',
                  }}
                >
                  {`Avg Turnover: ${summary?.turnover?.averageSeconds == null ? '\u2014' : formatClock(summary.turnover.averageSeconds)}`}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {`Target: ${formatTurnoverLabel(summary?.turnover?.targetSeconds ?? 300)} (Configurable)`}
                </Typography>
              </SummaryCard>

              <SummaryCard
                testId="venue-stat-book"
                icon={<EventAvailableIcon fontSize="small" />}
                label="Today's Bookings"
                value={`${summary?.bookings?.total ?? board.onTheBook} Total`}
              >
                <Typography variant="body2" color="text.secondary">
                  {`${summary?.bookings?.checkedIn || 0} Checked In · ${summary?.bookings?.walkIns || 0} Waiting Walk-ins`}
                </Typography>
              </SummaryCard>

              <SummaryCard
                testId="venue-stat-groups"
                icon={<GroupsIcon fontSize="small" />}
                label="Active Groups"
                value={`${summary?.groups?.inProgress || 0} In Progress`}
              >
                <Typography variant="body2" color="text.secondary" data-testid="venue-group-readiness">
                  {summary?.groups?.readiness
                    || `${summary?.groups?.confirmed || 0} Confirmed${summary?.groups?.nextTime ? ` · Next ${summary.groups.nextTime}` : ''}`}
                </Typography>
              </SummaryCard>

              <SummaryCard
                testId="venue-stat-alerts"
                icon={<WarningAmberIcon fontSize="small" />}
                label="Open Alerts"
                value={`${summary?.alerts?.actionNeeded || board.attention} Action Needed`}
                active={Boolean(alertKey)}
                onClick={() => {
                  const first = summary?.alerts?.items?.[0]?.key
                  if (!first) return
                  setAlertKey((current) => (current ? '' : first))
                }}
              >
                <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
                  {(summary?.alerts?.safetyStops || 0) > 0 ? (
                    <StatusPill tone="error" label={`${summary.alerts.safetyStops} SAFETY_STOP`} />
                  ) : null}
                  {(summary?.alerts?.flaggedBookings || 0) > 0 ? (
                    <StatusPill tone="default" label={`${summary.alerts.flaggedBookings} Flagged Booking`} />
                  ) : null}
                  {board.openIncidents ? (
                    <StatusPill tone="warning" label={`${board.openIncidents} Incidents`} />
                  ) : null}
                </Stack>
                {(summary?.alerts?.items || []).length > 0 ? (
                  <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
                    {summary.alerts.items.map((item) => (
                      <Chip
                        key={item.key}
                        size="small"
                        label={item.label}
                        data-testid={`venue-alert-${item.key}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          setAlertKey((current) => (current === item.key ? '' : item.key))
                        }}
                        sx={{
                          fontWeight: 700,
                          border: alertKey === item.key ? '1px solid #9EE7F0' : '1px solid transparent',
                        }}
                      />
                    ))}
                  </Stack>
                ) : null}
              </SummaryCard>
            </Box>

            <Stack spacing={0.5}>
            <Stack
              direction="row"
              spacing={1.5}
              alignItems="center"
              data-testid="venue-arrivals"
              sx={{ overflowX: 'auto', minHeight: 28, py: 0 }}
            >
              <Typography variant="overline" color="text.secondary" sx={{ flexShrink: 0, lineHeight: 1, my: 0 }}>
                Arriving ±30 min
              </Typography>
              {(board.arrivals || []).length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.2 }}>
                  No players are scheduled in the next half hour.
                </Typography>
              ) : (
                board.arrivals.map((arrival) => (
                  <Stack
                    key={arrival.slotId}
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    data-testid={`venue-arrival-${arrival.slotId}`}
                    sx={{
                      flexShrink: 0,
                      px: 1,
                      py: 0.25,
                      borderRadius: 1,
                      border: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'background.paper',
                    }}
                  >
                    <Typography variant="body2" noWrap sx={{ lineHeight: 1.2 }}>
                      {`${arrival.name} · ${arrival.time} · ${arrival.machineName} · Load ${String(arrival.loadWindow).split('–')[0]}`}
                    </Typography>
                    <StatusPill
                      tone={arrival.eligible ? 'success' : 'warning'}
                      label={arrival.eligibilityLabel}
                    />
                    {atDesk && arrival.canCheckIn ? (
                      <Button
                        size="small"
                        variant="contained"
                        disabled={checkingIn === arrival.slotId}
                        onClick={() => checkInArrival(arrival.slotId)}
                        data-testid={`venue-arrival-checkin-${arrival.slotId}`}
                        sx={{ minHeight: 28, py: 0 }}
                      >
                        {checkingIn === arrival.slotId ? 'Checking in' : 'Check In'}
                      </Button>
                    ) : null}
                  </Stack>
                ))
              )}
            </Stack>

            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ minHeight: 28 }}>
              <Typography component="h3" variant="h6" sx={{ fontWeight: 700, lineHeight: 1.1, my: 0 }}>
                Machine Status
              </Typography>
              <Button variant="text" onClick={() => setReloadKey((value) => value + 1)} sx={{ minHeight: 28, py: 0 }} data-testid="venue-dashboard-refresh">
                Refresh
              </Button>
            </Stack>

            {!board.cards.length ? (
              <Alert severity="info" data-testid="venue-dashboard-empty">
                No machines at this venue yet. A machine shows up here after it is assigned to the venue and connects to the cloud.
                {canControl ? (
                  <Box sx={{ mt: 1 }}>
                    <Button variant="contained" onClick={() => openMenu('venue-machines')} sx={{ minHeight: 44 }}>
                      Add a machine
                    </Button>
                  </Box>
                ) : null}
              </Alert>
            ) : (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, minmax(0, 1fr))' },
                  alignItems: 'start',
                  gap: 1,
                }}
              >
                {board.cards.filter((card) => !alertKey || card.alertKeys?.includes(alertKey)).map((card) => {
                  const liveMachine = liveById[card.instanceId] || {}
                  const status = machineLiveStatus(card, {
                    ...liveMachine,
                    sessionActive: liveMachine.sessionActive === true || card.activity === 'playing',
                    playerName: liveMachine.playerName || null,
                    groupSessionId: liveMachine.groupSessionId || card.groupBookingId,
                    staffFlag: card.flaggedBooking ? 'flagged' : null,
                  }, new Date())
                  const mode = cardPresentation(card, status)
                  const detail = status.detail || card.headline
                  const named = card.productLabel && !String(card.displayName).toLowerCase().includes(card.productLabel.toLowerCase())
                    ? `${card.displayName} · ${card.productLabel}`
                    : card.displayName
                  const endMs = Date.parse(card.reservationEnd || '')
                  const startMs = Date.parse(card.reservationStart || '')
                  const remainingSec = Number.isFinite(endMs) ? Math.round((endMs - clockNow) / 1000) : null
                  const durationSec = Number.isFinite(startMs) && Number.isFinite(endMs)
                    ? Math.max(0, Math.round((endMs - startMs) / 1000))
                    : null
                  const timer = remainingSec != null && remainingSec > 0
                    ? `${formatClock(remainingSec)} left`
                    : (durationSec != null ? `${formatClock(Math.max(0, Math.round((clockNow - startMs) / 1000)))} / ${formatClock(durationSec)}` : '')
                  const startedMs = Date.parse(card.turnover?.startedAt || '')
                  const elapsed = Number.isFinite(startedMs) ? Math.max(0, Math.round((clockNow - startedMs) / 1000)) : 0
                  const overTarget = Boolean(card.turnover) && elapsed > card.turnover.targetSec
                  const gateText = card.gate?.ok === false ? (card.gate.reason || 'Gate refused') : 'Gate OK'
                  const openCard = () => setSelectedId(card.instanceId)
                  return (
                    <Box
                      key={card.instanceId}
                      component="article"
                      data-testid={`venue-machine-${card.instanceId}`}
                      data-mode={mode}
                      sx={{
                        p: 1,
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: mode === 'operating' ? (card.groupColor || '#49c07a') : (overTarget ? '#FFD59A' : 'divider'),
                        bgcolor: mode === 'operating' ? 'rgba(15, 154, 82, 0.08)' : 'background.paper',
                        position: 'relative',
                        height: mode === 'idle' ? 74 : 'auto',
                        overflow: 'hidden',
                        boxSizing: 'border-box',
                      }}
                    >
                      {/* First in the card, so Start Session stays above it and clickable. */}
                      {canControl && (mode === 'idle' || mode === 'turnover') ? (
                        <ButtonBase
                          aria-label={`Open ${named}`}
                          data-testid={`venue-open-machine-${card.instanceId}`}
                          onClick={openCard}
                          sx={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: 1.5,
                            '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.light', outlineOffset: -2 },
                          }}
                        />
                      ) : null}
                      <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="space-between" sx={{ mb: 0.5 }}>
                        <Typography component="h4" variant="body2" sx={{ fontWeight: 700 }} noWrap>
                          {named}
                        </Typography>
                        <StatusPill
                          tone={status.tone}
                          label={mode === 'turnover' ? 'USER_STANDBY' : status.label}
                          testId={`venue-activity-${card.instanceId}`}
                        />
                      </Stack>
                      {mode === 'operating' ? (
                        <Stack spacing={0.25} sx={{ mb: 0.75 }} data-testid={`venue-booking-${card.instanceId}`}>
                          <Typography variant="body2" noWrap>
                            {[card.groupName, card.playerName].filter(Boolean).join(' · ') || card.playerName || 'Player'}
                          </Typography>
                          <Typography variant="caption" noWrap data-testid={`venue-link-${card.instanceId}`}>
                            {[card.mediaName || 'Title not selected', timer || 'Session open'].join(' · ')}
                          </Typography>
                        </Stack>
                      ) : null}
                      {mode === 'turnover' ? (
                        <Stack spacing={0.25} sx={{ mb: 0.5 }} data-testid={`venue-booking-${card.instanceId}`}>
                          <Typography
                            variant="body2"
                            data-testid={`venue-turnover-${card.instanceId}`}
                            sx={{ color: overTarget ? '#FFD59A' : 'text.secondary', fontWeight: 700 }}
                          >
                            {`Turnover: ${formatClock(elapsed)} / ${formatClock(card.turnover.targetSec)} target`}
                          </Typography>
                          <Typography variant="body2">
                            {card.turnover.incomingName || card.playerName || card.nextBooking?.name || 'Next player'}
                          </Typography>
                          <Typography variant="body2" data-testid={`venue-link-${card.instanceId}`}>
                            {gateText}
                          </Typography>
                        </Stack>
                      ) : null}
                      {mode === 'idle' ? (
                        <Typography variant="body2" noWrap data-testid={`venue-booking-${card.instanceId}`}>
                          <Box component="span" data-testid={`venue-link-${card.instanceId}`}>{gateText}</Box>
                          {card.nextBooking
                            ? ` · Next: ${card.nextBooking.time} (${card.nextBooking.name})${card.nextBooking.ready === false ? ` · ${card.nextBooking.readiness}` : ''}`
                            : ' · Next: None'}
                        </Typography>
                      ) : null}
                      {mode !== 'operating' && mode !== 'turnover' && mode !== 'idle' ? (
                        <>
                          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }} data-testid={`venue-link-${card.instanceId}`}>
                            {mode === 'safety_stop' ? `Safety Stop · ${detail || healthLabel(card.healthState)}` : (detail || healthLabel(card.healthState))}
                            {card.flaggedBooking && !String(detail).includes('flagged') ? ' · Booking flagged' : ''}
                          </Typography>
                          <Typography variant="body2" sx={{ mb: 1.5 }} data-testid={`venue-booking-${card.instanceId}`}>
                            {card.playerName || card.nextBooking?.name || gateText}
                          </Typography>
                        </>
                      ) : null}
                      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                        {canStop && status.remoteStopAvailable && mode === 'operating' ? (
                          <Button
                            variant="outlined"
                            color="error"
                            disabled={stopping === card.instanceId}
                            onClick={() => setSafetyStopConfirmId(card.instanceId)}
                            sx={{ minHeight: 40 }}
                            data-testid={`venue-safety-stop-${card.instanceId}`}
                          >
                            {stopping === card.instanceId ? 'Sending stop' : 'Safety Stop'}
                          </Button>
                        ) : null}
                        {canStop && status.key === 'safety_stop' ? (
                          <Button
                            variant="outlined"
                            color="success"
                            disabled={starting === card.instanceId}
                            onClick={() => setStartConfirmId(card.instanceId)}
                            sx={{ minHeight: 40 }}
                            data-testid={`venue-safety-start-${card.instanceId}`}
                          >
                            {starting === card.instanceId ? 'Sending start' : 'Safety Start'}
                          </Button>
                        ) : null}
                        {canStartSession(card, status) ? (
                          <Button
                            variant="contained"
                            startIcon={<PlayArrowIcon />}
                            disabled={sessionStarting === card.instanceId}
                            onClick={() => startPlayerSession(card)}
                            sx={{ minHeight: 40 }}
                            data-testid={`venue-start-session-${card.instanceId}`}
                          >
                            {sessionStarting === card.instanceId ? 'Starting' : 'Start Session'}
                          </Button>
                        ) : null}
                        {atDesk && card.flaggedBooking && status.key === 'offline' ? (
                          <Button
                            variant="outlined"
                            onClick={() => openMenu('reservations')}
                            sx={{ minHeight: 40 }}
                            data-testid={`venue-reassign-${card.instanceId}`}
                          >
                            Reassign
                          </Button>
                        ) : null}
                        {canControl && mode !== 'idle' && mode !== 'turnover' ? (
                          <Button
                            variant="outlined"
                            onClick={openCard}
                            sx={{ minHeight: 32 }}
                            data-testid={`venue-open-machine-${card.instanceId}`}
                          >
                            Inspect
                          </Button>
                        ) : null}
                      </Stack>
                    </Box>
                  )
                })}
              </Box>
            )}
            </Stack>
          </>
        ) : null}
      </Stack>

      <PassScanDialog open={scanOpen} onClose={() => setScanOpen(false)} onDetected={checkInByPass} />

      <Dialog open={Boolean(startConfirmId)} onClose={() => setStartConfirmId('')} aria-labelledby="safety-start-confirm-title">
        <DialogTitle id="safety-start-confirm-title">Release the safety stop?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            The machine can move again once the stop is released. Check in person that the player is safe and the deck is clear first.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStartConfirmId('')} sx={{ minHeight: 44 }}>Cancel</Button>
          <Button
            color="success"
            variant="contained"
            onClick={() => remoteStart(startConfirmId)}
            sx={{ minHeight: 44 }}
            data-testid="safety-start-confirm"
          >
            Release stop
          </Button>
        </DialogActions>
      </Dialog>
      <SafetyStopConfirmDialog
        open={Boolean(safetyStopConfirmId)}
        scope="machine"
        targetLabel={(board?.cards || []).find((m) => m.instanceId === safetyStopConfirmId)?.displayName || safetyStopConfirmId}
        confirming={stopping === safetyStopConfirmId}
        onCancel={() => setSafetyStopConfirmId('')}
        onConfirm={() => remoteStop(safetyStopConfirmId)}
      />
      <SafetyStopConfirmDialog
        open={stopAllConfirmOpen}
        scope="all"
        targetLabel="every operating machine at this venue"
        confirming={stoppingAll}
        onCancel={() => setStopAllConfirmOpen(false)}
        onConfirm={stopAllMachines}
      />
    </PageScaffold>
  )
}
