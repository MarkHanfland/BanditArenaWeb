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
  getVenue,
  getVenueAvailability,
  listIncidents,
  listMedia,
  listVenueMediaLibrary,
  listPlayGroups,
  listSessions,
  listUsers,
  redeemSessionPass,
  getMachineLive,
} from '../../api/cloud'
import SimulatedChip from '../../components/shared/SimulatedChip'
import { useVenue } from '../../session/VenueContext'
import { MachineNotes, useMachineCommands } from '../../session/useMachineCommands'
import { treadmillStateInfo } from '../../device/treadmillState'
import {
  buildVenueBoard,
  canStartSession,
  cardPresentation,
  formatClock,
  formatTurnoverLabel,
  healthLabel,
  hoursLine,
  machineLiveStatus,
  venueCalendarDate,
  venueZoneLabel,
} from './venueDashboard'
import PassScanDialog from './PassScanDialog'
import LiveQueuePage from './LiveQueuePage'
import MachineViewFrame from './machine/MachineViewFrame'
import TitleSwitchDialog from './machine/TitleSwitchDialog'
import { formatNotReady, isPassCode, passFailureMessage, passPayload, playReadinessText } from './frontDesk'

const STATUS_PILL = {
  success: { bg: 'rgba(45, 106, 79, 0.55)', color: '#9BE7C4', border: 'rgba(45, 106, 79, 0.9)' },
  error: { bg: 'rgba(100, 30, 30, 0.55)', color: '#FFB4B4', border: 'rgba(100, 30, 30, 0.9)' },
  warning: { bg: 'rgba(122, 77, 5, 0.55)', color: '#FFD59A', border: 'rgba(122, 77, 5, 0.9)' },
  info: { bg: 'rgba(30, 110, 120, 0.45)', color: '#9EE7F0', border: 'rgba(77, 182, 196, 0.7)' },
  default: { bg: 'rgba(255,255,255,0.06)', color: '#cfd8dc', border: 'rgba(255,255,255,0.12)' },
}

function venueTurnoverSeconds(venue) {
  const minutes = Number(venue?.turnoverMinutes)
  if (venue?.turnoverMinutes != null && venue.turnoverMinutes !== ''
    && Number.isFinite(minutes) && minutes >= 0) {
    return Math.round(minutes * 60)
  }
  return 5 * 60
}

/** The walk-in form is on Reservations, so ask for it before that page opens. */
function openWalkIn() {
  try {
    window.sessionStorage.setItem('bandit.openWalkIn', '1')
  } catch {
    // Reservations still opens, and the form is one tap away.
  }
  openMenu('reservations')
}

function openMenu(id) {
  window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: id }))
}

function SummaryCard({ icon, label, value, children, testId, active = false }) {
  return (
    <Box
      data-testid={testId}
      sx={{
        p: 1.5,
        borderRadius: 2,
        border: '1px solid',
        borderColor: active ? 'primary.light' : 'divider',
        bgcolor: 'background.paper',
        minHeight: 112,
        minWidth: 0,
        textAlign: 'left',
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
      <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.2, mb: 0.75 }}>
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
  const profile = venueCtx?.venue?.policyProfile || 'booking'
  // Only a booking venue has the Reservations screen. A training venue runs cohort seats.
  const takesBookings = profile === 'booking'
  const training = profile === 'training'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [bookNote, setBookNote] = useState('')
  const [board, setBoard] = useState(null)
  const [liveById, setLiveById] = useState({})
  const [zone, setZone] = useState('')
  const [hours, setHours] = useState('')
  const [stopping, setStopping] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [live, setLive] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [startConfirmId, setStartConfirmId] = useState('')
  const [safetyStopConfirmId, setSafetyStopConfirmId] = useState('')
  const [stopAllConfirmOpen, setStopAllConfirmOpen] = useState(false)
  const [stoppingAll, setStoppingAll] = useState(false)
  const [switching, setSwitching] = useState(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [scanNote, setScanNote] = useState('')
  const [alertKey, setAlertKey] = useState('')
  const [clockNow, setClockNow] = useState(() => Date.now())
  const [checkingIn, setCheckingIn] = useState('')

  const machinesNow = useMachineCommands(venueId, () => setReloadKey((value) => value + 1))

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
      blocks: Object.fromEntries((availability.data?.machines || []).map((machine) => [machine.instanceId, machine.blocks])),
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
    if (result.error) {
      machinesNow.say('check-in', { severity: 'error', text: result.error })
      return
    }
    const readiness = playReadinessText(result.data?.readiness)
    machinesNow.say('check-in', readiness && readiness !== 'Eligible to Play'
      ? { severity: 'warning', text: `Checked in. ${readiness}` }
      : { severity: 'success', text: 'Checked in. Eligible to Play' })
    setReloadKey((value) => value + 1)
  }

  const nameOf = (instanceId) => (board?.cards || []).find((card) => card.instanceId === instanceId)?.displayName || instanceId

  const command = async (instanceId, payload, names = {}) => {
    setStopping(payload.type === 'safety-stop' ? instanceId : '')
    const sent = await machinesNow.ask(instanceId, payload, { machineName: nameOf(instanceId), ...names })
    setStopping('')
    return sent
  }

  const remoteStop = (instanceId) => {
    setSafetyStopConfirmId('')
    return command(instanceId, { type: 'safety-stop' })
  }

  const startPlayerSession = async (card) => {
    await command(card.instanceId, {
      type: 'session-start',
      reservationId: card.reservationId,
      ...(card.mediaId ? { mediaId: card.mediaId } : {}),
    }, { playerName: card.playerName })
  }

  const remoteStart = (instanceId) => {
    setStartConfirmId('')
    return command(instanceId, { type: 'safety-start' })
  }

  const stopAllMachines = async () => {
    setStopAllConfirmOpen(false)
    setStoppingAll(true)
    await machinesNow.stopAll()
    setStoppingAll(false)
  }

  const switchTitle = (item) => {
    const target = switching
    setSwitching(null)
    command(target.instanceId, { type: 'session-title', mediaId: item.mediaId }, { titleName: item.name || item.title })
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
      {atDesk && takesBookings ? (
        <Button
          variant="outlined"
          startIcon={<AddIcon />}
          onClick={openWalkIn}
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
          disabled={stoppingAll || Boolean(board && !board.cards?.length)}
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
        key={selectedId}
        title={board?.cards?.find((card) => card.instanceId === selectedId)?.displayName || 'Machine'}
        backLabel="Venue Dashboard"
        onBack={() => setSelectedId('')}
        venueId={venueId}
        instanceId={selectedId}
        live={live}
        onOpenInstance={setSelectedId}
        commands={machinesNow}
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
        open={(loading && !board) || Boolean(stopping || checkingIn) || stoppingAll}
        message={
          stoppingAll ? 'Stopping machines…'
            : stopping ? 'Sending safety stop…'
              : checkingIn ? 'Checking in…'
                : 'Loading the venue…'
        }
      />
      <Stack spacing={2.5} data-testid="venue-dashboard">
        {error ? <Alert severity="error">{error}</Alert> : null}
        {bookNote ? <Alert severity="warning">{bookNote}</Alert> : null}
        <MachineNotes notes={machinesNow.notes} onClose={machinesNow.clear} testId="venue-command-note" />
        {scanNote ? <Alert severity="info" data-testid="venue-scan-note" onClose={() => setScanNote('')}>{scanNote}</Alert> : null}

        {board ? (
          <>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' },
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
                  {`Target: ${formatTurnoverLabel(summary?.turnover?.targetSeconds ?? 300)}`}
                </Typography>
              </SummaryCard>

              <SummaryCard
                testId="venue-stat-book"
                icon={<EventAvailableIcon fontSize="small" />}
                label={training ? "Today's Cohort Seats" : "Today's Bookings"}
                value={`${summary?.bookings?.total ?? board.onTheBook} Total`}
              >
                <Typography variant="body2" color="text.secondary">
                  {[
                    `${summary?.bookings?.checkedIn || 0} Checked In`,
                    `${summary?.bookings?.completed || 0} Completed`,
                    ...(takesBookings ? [`${summary?.bookings?.walkIns || 0} Waiting Walk-ins`] : []),
                  ].join(' · ')}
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
                value={`${summary?.alerts?.actionNeeded ?? board.attention} Action Needed`}
                active={Boolean(alertKey)}
              >
                {(summary?.alerts?.items || []).length || board.openIncidents ? (
                  <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
                    {summary.alerts.items.map((item) => (
                      <Chip
                        key={item.key}
                        size="small"
                        label={item.label}
                        data-testid={`venue-alert-${item.key}`}
                        aria-pressed={alertKey === item.key}
                        onClick={() => setAlertKey((current) => (current === item.key ? '' : item.key))}
                        sx={{
                          minHeight: 32,
                          fontWeight: 700,
                          border: alertKey === item.key ? '1px solid #9EE7F0' : '1px solid transparent',
                        }}
                      />
                    ))}
                    {board.openIncidents ? (
                      <Chip
                        size="small"
                        label={`${board.openIncidents} open incident${board.openIncidents === 1 ? '' : 's'}`}
                        data-testid="venue-alert-incidents"
                        onClick={() => openMenu('incidents')}
                        sx={{ minHeight: 32, fontWeight: 700 }}
                      />
                    ) : null}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">Nothing needs attention.</Typography>
                )}
              </SummaryCard>
            </Box>
            {alertKey ? (
              <Alert
                severity="info"
                data-testid="venue-alert-filter"
                action={<Button color="inherit" onClick={() => setAlertKey('')} sx={{ minHeight: 44 }}>Show all machines</Button>}
              >
                {`Showing the machines with: ${summary?.alerts?.items?.find((item) => item.key === alertKey)?.label || 'no open alert of this kind'}.`}
              </Alert>
            ) : null}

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
                        sx={{ minHeight: 44, py: 0 }}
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
              <Button variant="text" onClick={() => setReloadKey((value) => value + 1)} sx={{ minHeight: 44, py: 0 }} data-testid="venue-dashboard-refresh">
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
                  const gateText = card.block?.now ? card.block.text : card.gate.reason
                  const nextText = [
                    card.nextBooking ? `Next: ${card.nextBooking.time} (${card.nextBooking.name})` : '',
                    card.nextBooking?.ready === false ? card.nextBooking.readiness : '',
                    card.block && !card.block.now ? card.block.text : '',
                  ].filter(Boolean).join(' · ')
                  const waiting = machinesNow.pending.includes(card.instanceId)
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
                        minHeight: 74,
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
                      <Stack direction="row" spacing={0.75} useFlexGap alignItems="center" justifyContent="space-between" sx={{ mb: 0.5, flexWrap: 'wrap' }}>
                        <Typography component="h4" variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                          {named}
                        </Typography>
                        <SimulatedChip when={liveMachine.simulated} testId={`venue-simulated-${card.instanceId}`} />
                        <StatusPill
                          tone={status.tone}
                          label={mode === 'turnover' ? 'USER_STANDBY' : status.label}
                          testId={`venue-activity-${card.instanceId}`}
                        />
                      </Stack>
                      {mode === 'operating' ? (
                        <Stack spacing={0.25} sx={{ mb: 0.75 }} data-testid={`venue-booking-${card.instanceId}`}>
                          <Typography variant="body2" noWrap>
                            {[card.groupName, card.playerName].filter(Boolean).join(' · ') || 'Running with no Player session'}
                          </Typography>
                          <Typography variant="caption" noWrap data-testid={`venue-link-${card.instanceId}`}>
                            {[card.mediaName || 'Title not selected', timer || 'Session open'].join(' · ')}
                          </Typography>
                          {nextText ? (
                            <Typography variant="caption" color="text.secondary" noWrap data-testid={`venue-next-${card.instanceId}`}>{nextText}</Typography>
                          ) : null}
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
                          {card.checkInStatus ? ` · ${card.playerName || 'Player'} · ${card.checkInLabel} · ${card.reservationTime}` : ''}
                          {` · ${nextText || 'Next: None'}`}
                        </Typography>
                      ) : null}
                      {mode !== 'operating' && mode !== 'turnover' && mode !== 'idle' ? (
                        <>
                          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }} data-testid={`venue-link-${card.instanceId}`}>
                            {mode === 'safety_stop' ? `Safety Stop · ${detail || healthLabel(card.healthState)}` : (detail || healthLabel(card.healthState))}
                            {card.flaggedBooking && !String(detail).toLowerCase().includes('flagged') ? ' · Booking flagged' : ''}
                          </Typography>
                          <Typography variant="body2" sx={{ mb: 1.5 }} data-testid={`venue-booking-${card.instanceId}`}>
                            {card.playerName || nextText || 'Next: None'}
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
                            sx={{ minHeight: 44 }}
                            data-testid={`venue-safety-stop-${card.instanceId}`}
                          >
                            {stopping === card.instanceId ? 'Sending stop' : 'Safety Stop'}
                          </Button>
                        ) : null}
                        {canStop && training && status.key === 'operating' && card.playerUserId ? (
                          <>
                            <Button
                              variant="outlined"
                              disabled={waiting}
                              onClick={() => command(card.instanceId, { type: status.paused ? 'session-resume' : 'session-pause' })}
                              sx={{ minHeight: 44 }}
                              data-testid={`venue-${status.paused ? 'resume' : 'pause'}-${card.instanceId}`}
                            >
                              {status.paused ? 'Resume' : 'Pause'}
                            </Button>
                            <Button
                              variant="outlined"
                              disabled={waiting}
                              onClick={() => setSwitching({ instanceId: card.instanceId, machineName: card.displayName, mediaId: card.mediaId })}
                              sx={{ minHeight: 44 }}
                              data-testid={`venue-switch-${card.instanceId}`}
                            >
                              Switch Scenario
                            </Button>
                          </>
                        ) : null}
                        {canStop && status.key === 'safety_stop' ? (
                          <Button
                            variant="outlined"
                            color="success"
                            disabled={waiting}
                            onClick={() => setStartConfirmId(card.instanceId)}
                            sx={{ minHeight: 44 }}
                            data-testid={`venue-safety-start-${card.instanceId}`}
                          >
                            Safety Start
                          </Button>
                        ) : null}
                        {canStop && !card.block?.now && canStartSession(card, status) ? (
                          <Button
                            variant="contained"
                            startIcon={<PlayArrowIcon />}
                            disabled={waiting}
                            onClick={() => startPlayerSession(card)}
                            sx={{ minHeight: 44 }}
                            data-testid={`venue-start-session-${card.instanceId}`}
                          >
                            {waiting ? 'Starting' : training ? 'Start Run' : 'Start Session'}
                          </Button>
                        ) : null}
                        {atDesk && takesBookings && card.bookings.length > 0 && (status.key === 'offline' || status.key === 'link_down') ? (
                          <Button
                            variant="outlined"
                            onClick={() => openMenu('reservations')}
                            sx={{ minHeight: 44 }}
                            data-testid={`venue-reassign-${card.instanceId}`}
                          >
                            Reassign
                          </Button>
                        ) : null}
                        {canControl && mode !== 'idle' && mode !== 'turnover' ? (
                          <Button
                            variant="outlined"
                            onClick={openCard}
                            sx={{ minHeight: 44 }}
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
      <TitleSwitchDialog
        open={Boolean(switching)}
        venueId={venueId}
        currentMediaId={switching?.mediaId}
        machineName={switching?.machineName}
        noun="Scenario"
        onClose={() => setSwitching(null)}
        onPick={switchTitle}
      />
      <SafetyStopConfirmDialog
        open={Boolean(safetyStopConfirmId)}
        scope="machine"
        targetLabel={nameOf(safetyStopConfirmId)}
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
