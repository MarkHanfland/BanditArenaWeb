import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import HelpOutlineIcon from '@mui/icons-material/HelpOutline'
import StarRateIcon from '@mui/icons-material/StarRate'
import StopIcon from '@mui/icons-material/Stop'
import PageScaffold from '../../components/shared/PageScaffold'
import SafetyStopConfirmDialog from '../../components/shared/SafetyStopConfirmDialog'
import MediaReviewsDialog from '../../components/shared/MediaReviewsDialog'
import { MEDIA_BANNER_ASPECT, MEDIA_BANNER_MEDIA_SX } from '../../components/shared/mediaBannerSx'
import {
  durationLabel,
  intensityChipLabel,
  playerModeLabel,
  publicRating,
} from '../../components/shared/mediaPresentation'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import {
  getMachineLive,
  getVenue,
  listSessions,
  listUsers,
  listVenueMediaLibrary,
} from '../../api/cloud'
import { MachineNotes, useMachineCommands } from '../../session/useMachineCommands'
import { useVenue } from '../../session/VenueContext'
import { usePlayerSession } from '../../session/PlayerSessionContext'
import { useMediaSelection } from '../../session/MediaSelectionContext'
import { idleGateChecklist } from './liveQueue'
import { homeMachineStatus, readyStatus } from './venueDashboard'
import MachineViewFrame from './machine/MachineViewFrame'
import { ageYears } from './homeHousehold'

function openMenu(id) {
  window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: id }))
}

function mediaStorageKey(venueId) {
  return `bandit.home.selectedMedia.${venueId || 'none'}`
}

function playerStorageKey(venueId) {
  return `bandit.home.selectedPlayer.${venueId || 'none'}`
}

const LAUNCH_GREEN = '#00d4aa'
const PILL = '#2a3840'
const GOLD = '#e6b34c'
const MUTED = '#8b98a2'

// Fluid type tracks the machine card (cqi) and still respects the root font size.
const TYPE = {
  machine: 'clamp(1rem, 0.85rem + 0.9cqi, 1.45rem)',
  status: 'clamp(0.75rem, 0.68rem + 0.35cqi, 0.95rem)',
  section: 'clamp(1.05rem, 0.9rem + 0.7cqi, 1.55rem)',
  rating: 'clamp(1rem, 0.85rem + 0.85cqi, 1.7rem)',
  title: 'clamp(1.35rem, 1rem + 1.5cqi, 2.6rem)',
  meta: 'clamp(0.75rem, 0.68rem + 0.28cqi, 0.95rem)',
  body: 'clamp(0.9rem, 0.8rem + 0.4cqi, 1.2rem)',
  button: 'clamp(0.95rem, 0.85rem + 0.35cqi, 1.15rem)',
  hint: 'clamp(0.75rem, 0.7rem + 0.22cqi, 0.95rem)',
}

function MetaPill({ label, tone = 'fill' }) {
  const outlined = tone === 'outline'
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        height: 'clamp(1.6rem, 1.35rem + 0.5cqi, 2rem)',
        px: 'clamp(0.6rem, 0.45rem + 0.4cqi, 1rem)',
        borderRadius: '8px',
        fontSize: TYPE.meta,
        fontWeight: 650,
        lineHeight: 1,
        bgcolor: outlined ? 'transparent' : PILL,
        color: outlined ? GOLD : '#fff',
        border: outlined ? `1px solid ${GOLD}` : '1px solid transparent',
      }}
    >
      {label}
    </Box>
  )
}

function isOwnerPlayer(player) {
  return Boolean(player?.householdRole === 'owner' || player?.isOwner)
}

function ageBadge(player) {
  const age = ageYears(player?.dateOfBirth)
  if (!Number.isFinite(age)) return null
  if (age < 13) return '8+'
  if (age < 18) return '13+'
  return 'Adult'
}

function playerStatusLine(player, selected) {
  if (selected && isOwnerPlayer(player)) return { text: 'Selected / Owner', tone: 'selected' }
  if (selected) return { text: 'Selected', tone: 'selected' }
  const age = ageYears(player?.dateOfBirth)
  if (Number.isFinite(age) && age < 13) return { text: 'Parental Lock Active', tone: 'muted' }
  if (Number.isFinite(age) && age < 18 && !player?.guardianAuthorization?.authorized) {
    return { text: 'Guardian Required', tone: 'muted' }
  }
  if (Number.isFinite(age) && age >= 18) return { text: 'Adult', tone: 'muted' }
  return {
    text: player?.enrollmentState === 'active' ? 'Active' : (player?.enrollmentState || 'Pending'),
    tone: 'muted',
  }
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return `${parts[0][0] || ''}${parts[1]?.[0] || ''}`.toUpperCase()
}

function sessionServicesAlive(services) {
  const sessionServices = (services || []).filter((service) => service?.lifecycle === 'session')
  if (sessionServices.length === 0) return true
  return sessionServices.some((service) => service.running === true && service.hasHeartbeat === true)
}

function launchBlockReason(status, { sessionActive, riderName, hasRider, hasTitle }) {
  if (sessionActive) {
    return riderName
      ? `A session is in progress for ${riderName}.`
      : 'A session is in progress on this treadmill.'
  }
  if (status?.key === 'offline') return 'This treadmill is offline, so a session cannot be launched.'
  if (status?.key === 'link_down') return 'The link to this treadmill is down, so a session cannot be launched.'
  if (status?.key === 'safety_stop') return 'Safety stop is latched, so a session cannot be launched.'
  if (status?.key !== 'standby') return 'This treadmill is not standing by, so a session cannot be launched.'
  if (!hasRider) return 'Select who will ride before launching.'
  if (!hasTitle) return 'Select an experience before launching.'
  return ''
}

const STATUS_DOT = {
  success: LAUNCH_GREEN,
  info: LAUNCH_GREEN,
  warning: '#f5c518',
  error: '#ff5d5d',
  default: MUTED,
}

export default function HomeTreadmillPage() {
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const venue = venueCtx?.venue
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  const {
    mediaOptions,
    selectedMediaId,
    setSelectedMediaId,
    loadMedia,
    sessionActive,
    selected,
    setSelected,
    busy,
  } = usePlayerSession()
  const { openMediaSelection } = useMediaSelection()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dayPass, setDayPass] = useState(null)
  const [stopOpen, setStopOpen] = useState(false)
  const [releaseOpen, setReleaseOpen] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [machines, setMachines] = useState([])
  const [players, setPlayers] = useState([])
  const [library, setLibrary] = useState([])
  const [live, setLive] = useState(null)
  const [activeSession, setActiveSession] = useState(null)
  const [reviewsOpen, setReviewsOpen] = useState(false)
  const [machineViewOpen, setMachineViewOpen] = useState(false)
  const venueReady = !venueCtx || venueCtx.ready !== false
  // Do not show "no treadmill / no players" until the venue scope and first fetch finish.
  const bootstrapping = !venueReady || loading

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (venueCtx && venueCtx.ready === false) return
    if (!venueId) {
      setMachines([])
      setPlayers([])
      setLibrary([])
      setActiveSession(null)
      setLoading(false)
      return
    }
    if (!quiet) setLoading(true)
    const [detail, people, sessions, mediaLibrary] = await Promise.all([
      getVenue(venueId),
      listUsers(),
      listSessions({ venueId, limit: 20 }),
      listVenueMediaLibrary(venueId, { audience: 'player' }),
    ])
    if (detail.error) {
      setError(detail.error)
      setLoading(false)
      return
    }
    const nextMachines = detail.data?.venue?.machines || []
    setMachines(nextMachines)
    setDayPass(detail.data?.venue?.dayPass || null)
    const atVenue = (people.data?.users || []).filter((item) => !item.venueId || item.venueId === venueId)
    setPlayers(atVenue)
    const playing = (sessions.data?.sessions || []).find((session) =>
      session.status === 'active' && (!session.venueId || session.venueId === venueId))
    setActiveSession(playing || null)
    const titles = mediaLibrary.data?.titles || mediaLibrary.data?.media || []
    setLibrary(Array.isArray(titles) ? titles : [])
    if (loadMedia) await loadMedia()
    setError(mediaLibrary.error || '')
    setLoading(false)
  }, [venueCtx, venueId, loadMedia])

  const commands = useMachineCommands(venueId, () => load({ quiet: true }))

  useEffect(() => {
    load({ quiet: false })
  }, [load])

  useEffect(() => {
    if (!venueId || !venueReady) return undefined
    const timer = setInterval(() => load({ quiet: true }), 10000)
    return () => clearInterval(timer)
  }, [load, venueId, venueReady])

  const selectableMedia = useMemo(() => {
    // Only this household's library can be launched. The catalog adds its pictures and ratings.
    const catalog = new Map((mediaOptions || []).map((item) => [item.mediaId, item]))
    const byId = new Map()
    for (const entry of library || []) {
      if (!entry?.mediaId) continue
      if (entry.enabled === false) continue
      const existing = catalog.get(entry.mediaId) || {}
      byId.set(entry.mediaId, {
        ...existing,
        ...entry,
        name: entry.name || existing.name,
        image: entry.image || existing.image || existing.cover,
        demoVideo: entry.demoVideo || existing.demoVideo,
        displayAverageRating: entry.displayAverageRating ?? existing.displayAverageRating ?? null,
        ratingCount: entry.ratingCount ?? existing.ratingCount ?? 0,
        ratingBadge: entry.ratingBadge ?? existing.ratingBadge,
      })
    }
    return Array.from(byId.values()).filter((item) => item.mediaId && item.testMedia !== true)
  }, [library, mediaOptions])

  useEffect(() => {
    if (!venueId || !selectableMedia.length) return
    let stored = ''
    try {
      stored = window.localStorage.getItem(mediaStorageKey(venueId)) || ''
    } catch {
      stored = ''
    }
    const preferred = [
      selectedMediaId,
      stored,
      selectableMedia[0]?.mediaId,
    ].find((id) => id && selectableMedia.some((item) => item.mediaId === id))
    if (preferred && preferred !== selectedMediaId) {
      setSelectedMediaId(preferred)
    }
  }, [venueId, selectableMedia, selectedMediaId, setSelectedMediaId])

  useEffect(() => {
    if (!venueId || !selectedMediaId) return
    try {
      window.localStorage.setItem(mediaStorageKey(venueId), selectedMediaId)
    } catch {
      // Remembering the title is a convenience.
    }
  }, [venueId, selectedMediaId])

  const [selectedInstanceId, setSelectedInstanceId] = useState('')
  useEffect(() => {
    if (!machines.length) {
      setSelectedInstanceId('')
      return
    }
    if (selectedInstanceId && machines.some((item) => item.instanceId === selectedInstanceId)) return
    setSelectedInstanceId(machines[0].instanceId)
  }, [machines, selectedInstanceId])

  const machine = machines.find((item) => item.instanceId === selectedInstanceId) || machines[0] || null
  const instanceId = machine?.instanceId || ''
  const multiMachine = machines.length > 1
  const liveMachine = live?.machine && typeof live.machine === 'object' ? live.machine : null
  const playerSession = liveMachine?.playerSession && typeof liveMachine.playerSession === 'object'
    ? liveMachine.playerSession
    : null
  const reportedOpen = playerSession
    ? playerSession.active === true
    : liveMachine?.sessionActive === true
  const deviceSessionActive = reportedOpen && sessionServicesAlive(liveMachine?.services)

  useEffect(() => {
    if (!venueId || !instanceId) {
      setLive(null)
      return undefined
    }
    let cancelled = false
    const pull = async () => {
      const result = await getMachineLive(venueId, instanceId)
      if (!cancelled && result.data) setLive(result.data)
    }
    pull()
    const timer = setInterval(pull, 2000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [venueId, instanceId])

  const machineStatus = homeMachineStatus(machine, liveMachine
    ? { ...liveMachine, sessionActive: deviceSessionActive, playerSession }
    : null)
  const runningSession = sessionActive || deviceSessionActive || machineStatus.key === 'operating'
  const waiting = commands.pending.includes(instanceId)
  const readiness = [
    ...idleGateChecklist({}, liveMachine || {})
      .filter((row) => row.id === 'latch' || row.id === 'tracking')
      .map((row) => ({
        id: row.id,
        label: `${row.id === 'latch' ? 'Safety latch' : 'Tracking'}: ${row.detail}`,
        tone: row.ok == null ? 'default' : (row.ok ? 'success' : 'error'),
      })),
    ...(dayPass?.label ? [{ id: 'day-pass', label: dayPass.label, tone: dayPass.tone || 'default' }] : []),
  ]
  const cloudRide = !liveMachine || deviceSessionActive ? activeSession : null
  const machineReady = machineStatus.key === 'standby'
  const activePlayers = useMemo(
    () => players.filter((item) => item.enrollmentState === 'active'),
    [players],
  )
  const owner = activePlayers.find((item) => item.householdRole === 'owner' || item.isOwner)
    || activePlayers[0]
    || null

  // Bind the session rider: household player chosen on this page (CH1 / DH1).
  useEffect(() => {
    if (runningSession) return
    if (!venueId || activePlayers.length === 0) return
    let stored = ''
    try {
      stored = window.localStorage.getItem(playerStorageKey(venueId)) || ''
    } catch {
      stored = ''
    }
    const preferredId = [
      selected?.userId,
      stored,
      owner?.userId,
      activePlayers[0]?.userId,
    ].find((id) => id && activePlayers.some((player) => player.userId === id))
    if (!preferredId) return
    if (selected?.userId === preferredId) return
    const next = activePlayers.find((player) => player.userId === preferredId)
    if (!next) return
    setSelected({
      userId: next.userId,
      displayName: next.name || next.email || next.userId,
      name: next.name,
      email: next.email,
      ageAttested: next.ageAttested,
      householdRole: next.householdRole,
      isOwner: next.isOwner,
    })
  }, [venueId, activePlayers, owner?.userId, selected?.userId, setSelected, runningSession])

  useEffect(() => {
    if (!venueId || !selected?.userId || runningSession) return
    try {
      window.localStorage.setItem(playerStorageKey(venueId), selected.userId)
    } catch {
      // ignore storage failures
    }
  }, [venueId, selected?.userId, runningSession])

  useEffect(() => {
    if (!deviceSessionActive || !playerSession) return
    if (playerSession.userId && playerSession.userId !== selected?.userId) {
      const rider = players.find((player) => player.userId === playerSession.userId)
      setSelected({
        userId: playerSession.userId,
        displayName: rider?.name || playerSession.displayName || playerSession.userId,
        name: rider?.name || playerSession.displayName,
        email: rider?.email,
        ageAttested: rider?.ageAttested,
        householdRole: rider?.householdRole,
        isOwner: rider?.isOwner,
      })
    }
    const ridingMedia = playerSession.mediaId || cloudRide?.mediaId
    if (ridingMedia && ridingMedia !== selectedMediaId) {
      setSelectedMediaId(ridingMedia)
    }
  }, [
    deviceSessionActive,
    playerSession,
    cloudRide,
    players,
    selected?.userId,
    selectedMediaId,
    setSelected,
    setSelectedMediaId,
  ])

  const selectHouseholdPlayer = (player) => {
    if (runningSession || !player?.userId) return
    setSelected({
      userId: player.userId,
      displayName: player.name || player.email || player.userId,
      name: player.name,
      email: player.email,
      ageAttested: player.ageAttested,
      householdRole: player.householdRole,
      isOwner: player.isOwner,
    })
  }

  const currentTitle = useMemo(() => {
    const ridingMediaId = playerSession?.mediaId || ''
    const ridingTitle = playerSession?.titleName || playerSession?.mediaName || ''
    if (runningSession && (ridingMediaId || ridingTitle || cloudRide?.mediaId)) {
      const rideId = ridingMediaId || cloudRide?.mediaId || ''
      const fromRide = rideId
        ? selectableMedia.find((item) => item.mediaId === rideId)
        : selectableMedia.find((item) => item.name === ridingTitle || item.title === ridingTitle)
      if (fromRide) return fromRide
      return {
        mediaId: rideId,
        name: ridingTitle || cloudRide?.mediaName || rideId,
        image: cloudRide?.mediaImage || null,
      }
    }
    const fromSelection = selectableMedia.find((item) => item.mediaId === selectedMediaId) || null
    if (fromSelection) return fromSelection
    if (cloudRide?.mediaId) {
      return {
        mediaId: cloudRide.mediaId,
        name: cloudRide.mediaName || cloudRide.mediaId,
        image: cloudRide.mediaImage || null,
      }
    }
    if (live?.mediaId || live?.mediaName) {
      return {
        mediaId: live.mediaId || '',
        name: live.mediaName || live.playerTitle || live.mediaId,
        image: live.mediaImage || null,
      }
    }
    return null
  }, [
    selectableMedia,
    selectedMediaId,
    cloudRide,
    live,
    runningSession,
    playerSession,
  ])

  const titleName = currentTitle?.name || 'Select a title'
  const titleDuration = durationLabel(currentTitle)
  const titleImage = currentTitle?.image || currentTitle?.cover || null
  const titleRating = publicRating(currentTitle || {})
  const canLaunch = Boolean(
    machine
    && machineReady
    && !runningSession
    && !busy
    && !waiting
    && selected?.userId
    && selectableMedia.some((item) => item.mediaId === selectedMediaId),
  )
  const launchHint = machine
    ? launchBlockReason(machineStatus, {
      sessionActive: runningSession,
      riderName: playerSession?.displayName || liveMachine?.playerName || selected?.displayName || '',
      hasRider: Boolean(selected?.userId),
      hasTitle: selectableMedia.some((item) => item.mediaId === selectedMediaId),
    })
    : ''

  useEffect(() => {
    if (!instanceId) return undefined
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
        // The view still opens for this treadmill.
      }
      setMachineViewOpen(true)
    }
    openPending()
    window.addEventListener('bandit:session-started', openPending)
    return () => window.removeEventListener('bandit:session-started', openPending)
  }, [instanceId])

  const machineName = machine?.displayName || 'This treadmill'
  const title = readyStatus(currentTitle)

  const launchSession = async () => {
    const sent = await commands.ask(instanceId, {
      type: 'session-start', userId: selected.userId, mediaId: selectedMediaId,
    }, { machineName, playerName: selected.displayName })
    if (await sent.answered) setMachineViewOpen(true)
  }

  const stopMachine = async () => {
    setStopOpen(false)
    setStopping(true)
    await commands.ask(instanceId, { type: 'safety-stop' }, { machineName })
    setStopping(false)
  }

  const openMediaPicker = () => {
    if (runningSession) return
    openMediaSelection({
      media: selectableMedia,
      selectedMediaId,
      venueName: venue?.name || '',
      policyProfile: venue?.policyProfile || 'home',
      testIdPrefix: 'home-media-select',
      onSelect: (item) => {
        if (item?.mediaId) setSelectedMediaId(item.mediaId)
      },
    })
  }

  if (machineViewOpen && instanceId) {
    return (
      <MachineViewFrame
        title={machine?.displayName || 'My Home Treadmill'}
        backLabel="My Home Treadmill"
        onBack={() => setMachineViewOpen(false)}
        venueId={venueId}
        instanceId={instanceId}
        live={live}
        commands={commands}
      />
    )
  }

  return (
    <PageScaffold
      title="My Home Treadmill"
      tone="immersive"
      fill
    >
      <Stack
        spacing={2}
        data-testid="home-treadmill"
        sx={{
          width: '100%',
          minWidth: 0,
          flex: '1 1 auto',
          minHeight: 0,
          height: '100%',
          alignItems: 'stretch',
        }}
      >
        {error ? <Alert severity="error" sx={{ flexShrink: 0 }}>{error}</Alert> : null}
        <MachineNotes notes={commands.notes} onClose={commands.clear} testId="home-command-note" />

        <Box
          component="article"
          data-testid="home-machine-card"
          sx={{
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.12)',
            bgcolor: 'rgba(255,255,255,0.03)',
            width: '100%',
            minWidth: 0,
            flex: '1 1 auto',
            minHeight: 0,
            alignSelf: 'stretch',
            overflow: 'visible',
            display: 'flex',
            flexDirection: 'column',
            containerType: 'inline-size',
            containerName: 'home-machine',
          }}
        >
          {bootstrapping ? (
            <Stack
              spacing={1.5}
              alignItems="center"
              justifyContent="center"
              data-testid="home-treadmill-loading"
              sx={{ flex: 1, minHeight: 240, py: 6 }}
            >
              <CircularProgress size={32} />
              <Typography color="text.secondary">Loading household…</Typography>
            </Stack>
          ) : null}
          {!bootstrapping && machine ? (
            <Stack
              direction="row"
              alignItems="flex-start"
              spacing={2}
              useFlexGap
              flexWrap="wrap"
              data-testid="home-machine-heading"
              sx={{
                flexShrink: 0,
                px: 2,
                py: 1.5,
                borderBottom: '1px solid rgba(255,255,255,0.12)',
              }}
            >
              <Typography
                component="h3"
                data-testid="home-machine-name"
                sx={{ fontWeight: 650, color: '#fff', fontSize: TYPE.machine, lineHeight: 1.3, pt: 0.15 }}
              >
                {machine.displayName || machine.instanceId}
              </Typography>
              <Stack spacing={0.35} data-testid="home-machine-status" sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <Box
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      flexShrink: 0,
                      bgcolor: STATUS_DOT[machineStatus.tone] || MUTED,
                      boxShadow: machineReady ? '0 0 8px rgba(0,212,170,0.8)' : 'none',
                    }}
                  />
                  <Typography sx={{ color: '#fff', fontWeight: 650, fontSize: TYPE.status, letterSpacing: 0.3 }}>
                    {machineStatus.label}
                  </Typography>
                </Stack>
                {launchHint ? (
                  <Typography data-testid="home-launch-hint" sx={{ color: MUTED, fontSize: TYPE.hint, maxWidth: '46ch', lineHeight: 1.35 }}>
                    {launchHint}
                  </Typography>
                ) : null}
                <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" data-testid="home-readiness" sx={{ pt: 0.5 }}>
                  {readiness.map((item) => (
                    <Chip key={item.id} size="small" variant="outlined" color={item.tone} label={item.label} data-testid={`home-ready-${item.id}`} />
                  ))}
                </Stack>
              </Stack>
              <Stack direction="row" spacing={1} sx={{ ml: 'auto' }}>
                {caps.runsMachines && machineStatus.remoteStopAvailable ? (
                  <Button
                    color="error"
                    variant="contained"
                    startIcon={<StopIcon />}
                    disabled={stopping}
                    onClick={() => setStopOpen(true)}
                    sx={{ minHeight: 44, fontWeight: 700 }}
                    data-testid="home-safety-stop"
                  >
                    {stopping ? 'Sending stop' : 'Safety Stop'}
                  </Button>
                ) : null}
                {caps.runsMachines && machineStatus.key === 'safety_stop' && liveMachine?.linkUp === true ? (
                  <Button
                    color="success"
                    variant="contained"
                    disabled={waiting}
                    onClick={() => setReleaseOpen(true)}
                    sx={{ minHeight: 44, fontWeight: 700 }}
                    data-testid="home-safety-start"
                  >
                    Safety Start
                  </Button>
                ) : null}
              </Stack>
            </Stack>
          ) : null}

          {!bootstrapping ? (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.75fr) minmax(280px, 0.85fr)' },
              gap: 2,
              width: '100%',
              flex: '1 1 auto',
              minHeight: 0,
              p: { xs: 1.5, md: 2 },
              alignItems: 'start',
              overflow: 'auto',
            }}
          >
          <Box
            sx={{
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            {!machine ? (
              <Box sx={{ p: { xs: 2, md: 2.5 } }}>
                <Alert severity="info">
                  {venueReady && !venueId
                    ? 'Select a household venue to see its treadmill.'
                    : 'No treadmill is assigned to this household yet.'}
                  {caps.venueAdmin && venueId ? (
                    <Box sx={{ mt: 1 }}>
                      <Button variant="contained" onClick={() => openMenu('venue-configuration')}>
                        Open Venue Settings
                      </Button>
                    </Box>
                  ) : null}
                </Alert>
              </Box>
            ) : (
              <>
                <Box data-testid="home-active-title" sx={{ display: 'flow-root', minWidth: 0 }}>
                  <Typography
                    component="h3"
                    sx={{
                      fontWeight: 650,
                      color: '#fff',
                      fontSize: TYPE.section,
                      lineHeight: 1.2,
                      mb: 1.5,
                    }}
                  >
                    Selected Experience
                  </Typography>
                  <Box
                    data-testid="home-title-banner"
                    sx={{
                      float: { xs: 'none', md: 'left' },
                      width: { xs: '100%', md: '58%' },
                      aspectRatio: MEDIA_BANNER_ASPECT,
                      position: 'relative',
                      mr: { md: 2.5 },
                      mb: 2,
                      overflow: 'hidden',
                      bgcolor: '#0e1418',
                      borderRadius: '10px',
                      border: '1px solid rgba(255,255,255,0.28)',
                      boxShadow: '0 10px 24px rgba(0,0,0,0.55)',
                    }}
                  >
                    {titleImage ? (
                      <Box component="img" src={titleImage} alt="" sx={MEDIA_BANNER_MEDIA_SX} />
                    ) : null}
                  </Box>
                  <Stack
                      spacing={0}
                      sx={{
                        minWidth: 0,
                        px: 2.5,
                        py: 2,
                        justifyContent: 'center',
                      }}
                    >
                      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.75 }}>
                        {titleRating.showStars ? (
                          <>
                            <StarRateIcon sx={{ fontSize: TYPE.rating, color: '#f5c518' }} />
                            <Typography sx={{ fontWeight: 700, color: '#fff', fontSize: TYPE.rating, lineHeight: 1 }}>
                              {titleRating.average.toFixed(1)}
                            </Typography>
                            <Typography
                              component="button"
                              type="button"
                              data-testid="home-title-reviews"
                              onClick={() => setReviewsOpen(true)}
                              sx={{
                                color: 'primary.main',
                                fontWeight: 650,
                                fontSize: TYPE.body,
                                lineHeight: 1,
                                fontFamily: 'inherit',
                                background: 'none',
                                border: 'none',
                                p: 0,
                                cursor: 'pointer',
                                textDecoration: 'underline',
                                textUnderlineOffset: '0.15em',
                              }}
                            >
                              ({titleRating.count})
                            </Typography>
                          </>
                        ) : (
                          <Typography sx={{ color: LAUNCH_GREEN, fontWeight: 700, fontSize: TYPE.body }}>New</Typography>
                        )}
                      </Stack>
                      <Typography
                        data-testid="home-title-name"
                        sx={{
                          fontWeight: 700,
                          color: '#fff',
                          fontSize: TYPE.title,
                          lineHeight: 1.15,
                          letterSpacing: '-0.02em',
                          overflowWrap: 'anywhere',
                          mb: 1.25,
                        }}
                      >
                        {titleName}
                      </Typography>
                      {currentTitle?.description ? (
                        <Typography
                          data-testid="home-title-description"
                          sx={{
                            color: MUTED,
                            fontSize: TYPE.hint,
                            fontWeight: 450,
                            lineHeight: 1.4,
                            mb: 1.25,
                            display: '-webkit-box',
                            WebkitLineClamp: 4,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {currentTitle.description}
                        </Typography>
                      ) : null}
                      <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mb: 1.25 }}>
                        <MetaPill label={playerModeLabel(currentTitle || {}) === 'Solo' ? 'Solo' : playerModeLabel(currentTitle || {})} />
                        {currentTitle?.ageRating ? <MetaPill label={currentTitle.ageRating} /> : null}
                        {intensityChipLabel(currentTitle?.intensityLevel) ? (
                          <MetaPill label={intensityChipLabel(currentTitle.intensityLevel)} tone="outline" />
                        ) : null}
                      </Stack>
                      {titleDuration ? (
                        <Typography sx={{ color: '#e7eef2', fontSize: TYPE.body, fontWeight: 500, lineHeight: 1.2, mb: 1.5 }}>
                          {titleDuration}
                        </Typography>
                      ) : null}
                      <Box
                        data-testid="home-title-ready"
                        sx={{
                          alignSelf: 'flex-start',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 0.75,
                          height: 'clamp(1.75rem, 1.5rem + 0.5cqi, 2.25rem)',
                          pl: 1,
                          pr: 1.5,
                          borderRadius: 999,
                          bgcolor: title.ready ? 'rgba(46, 204, 154, 0.16)' : 'rgba(255,255,255,0.08)',
                          color: title.ready ? '#3ddc97' : '#cfd8dc',
                          fontSize: TYPE.meta,
                          fontWeight: 700,
                        }}
                      >
                        {title.ready ? <CheckCircleIcon sx={{ fontSize: TYPE.body }} /> : <HelpOutlineIcon sx={{ fontSize: TYPE.body }} />}
                        {title.label}
                      </Box>
                    </Stack>
                </Box>

                <Stack spacing={1.5} sx={{ width: '100%', flexShrink: 0 }}>
                  {multiMachine ? (
                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" data-testid="home-machine-picker">
                      {machines.map((item) => (
                        <Chip
                          key={item.instanceId}
                          clickable
                          color={item.instanceId === instanceId ? 'primary' : 'default'}
                          variant={item.instanceId === instanceId ? 'filled' : 'outlined'}
                          label={item.displayName || item.instanceId}
                          onClick={() => setSelectedInstanceId(item.instanceId)}
                        />
                      ))}
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => openMenu('venue-machines')}
                        sx={{ minHeight: 44 }}
                        data-testid="home-open-machines"
                      >
                        All machines
                      </Button>
                    </Stack>
                  ) : null}
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <Button
                      variant="outlined"
                      onClick={() => setMachineViewOpen(true)}
                      disabled={!instanceId}
                      data-testid="home-view-machine"
                      sx={{
                        flex: 1,
                        minHeight: 'clamp(2.75rem, 2.2rem + 1cqi, 3.5rem)',
                        borderRadius: '10px',
                        textTransform: 'none',
                        color: '#fff',
                        borderColor: 'rgba(255,255,255,0.22)',
                        fontWeight: 650,
                        fontSize: TYPE.button,
                      }}
                    >
                      View
                    </Button>
                    <Button
                      variant="outlined"
                      onClick={openMediaPicker}
                      disabled={runningSession || selectableMedia.length === 0}
                      data-testid="home-change-title"
                      sx={{
                        flex: 1,
                        minHeight: 'clamp(2.75rem, 2.2rem + 1cqi, 3.5rem)',
                        borderRadius: '10px',
                        textTransform: 'none',
                        color: '#fff',
                        borderColor: 'rgba(255,255,255,0.22)',
                        fontWeight: 650,
                        fontSize: TYPE.button,
                      }}
                    >
                      Change Title
                    </Button>
                    <Button
                      variant="contained"
                      onClick={launchSession}
                      disabled={!canLaunch}
                      data-testid="home-launch"
                      sx={{
                        flex: 1.15,
                        minHeight: 'clamp(2.75rem, 2.2rem + 1cqi, 3.5rem)',
                        borderRadius: 999,
                        textTransform: 'none',
                        bgcolor: LAUNCH_GREEN,
                        color: '#041410',
                        fontWeight: 700,
                        fontSize: TYPE.button,
                        '&:hover': { bgcolor: '#00e6b8' },
                      }}
                    >
                      {waiting ? 'Waiting for the treadmill' : 'Launch Session'}
                    </Button>
                  </Stack>
                </Stack>
              </>
            )}
          </Box>

          <Box
            component="aside"
            data-testid="home-players-card"
            sx={{
              p: { xs: 2, md: 2.5 },
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
              minWidth: 0,
              minHeight: 0,
              alignSelf: 'start',
              overflow: 'auto',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <Typography
              component="h3"
              variant="h6"
              sx={{ fontWeight: 700, mb: 1.5, fontSize: TYPE.section, flexShrink: 0 }}
            >
              Household Players
            </Typography>
            <Stack spacing={0} sx={{ minHeight: 0, flex: '1 1 auto' }}>
              {players.length === 0 ? (
                <Typography color="text.secondary" data-testid="home-players-empty">
                  No household players enrolled yet.
                </Typography>
              ) : (
                players.map((player, index) => {
                  const active = player.enrollmentState === 'active'
                  const isSelected = selected?.userId === player.userId
                  const status = playerStatusLine(player, isSelected)
                  const badge = ageBadge(player)
                  const name = player.name || player.email || player.userId
                  return (
                    <Stack
                      key={player.userId}
                      direction="row"
                      alignItems="center"
                      spacing={1.25}
                      data-testid={`home-player-${player.userId}`}
                      aria-pressed={isSelected}
                      sx={{
                        py: 1.25,
                        borderTop: index === 0 ? 'none' : '1px solid',
                        borderColor: 'divider',
                        bgcolor: isSelected ? 'action.selected' : 'transparent',
                        borderRadius: isSelected ? 1 : 0,
                        px: 0.5,
                        opacity: active ? 1 : 0.55,
                      }}
                    >
                      <Box
                        sx={{
                          width: 'clamp(2rem, 1.6rem + 1.2cqi, 2.75rem)',
                          height: 'clamp(2rem, 1.6rem + 1.2cqi, 2.75rem)',
                          borderRadius: '50%',
                          flexShrink: 0,
                          display: 'grid',
                          placeItems: 'center',
                          bgcolor: '#2a3844',
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: TYPE.meta,
                        }}
                      >
                        {initials(name)}
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700, lineHeight: 1.2, fontSize: TYPE.body }}>{name}</Typography>
                        <Typography
                          variant="body2"
                          sx={{ color: status.tone === 'selected' ? LAUNCH_GREEN : 'text.secondary', fontWeight: status.tone === 'selected' ? 650 : 400, fontSize: TYPE.hint }}
                        >
                          {status.text}{!active ? ' · Not active' : ''}
                        </Typography>
                      </Box>
                      {badge ? (
                        <Chip
                          size="small"
                          label={badge}
                          variant="outlined"
                          sx={{ height: 'clamp(1.4rem, 1.2rem + 0.4cqi, 1.8rem)', fontWeight: 650, fontSize: TYPE.meta, borderColor: 'rgba(255,255,255,0.2)' }}
                        />
                      ) : null}
                      {isSelected ? null : (
                        <Button
                          size="small"
                          variant="outlined"
                          disabled={!active || runningSession}
                          onClick={() => selectHouseholdPlayer(player)}
                          sx={{
                            minWidth: 72,
                            minHeight: 44,
                            textTransform: 'none',
                            borderRadius: '8px',
                            borderColor: 'rgba(255,255,255,0.22)',
                            color: '#fff',
                            fontSize: TYPE.meta,
                          }}
                        >
                          Select
                        </Button>
                      )}
                    </Stack>
                  )
                })
              )}
            </Stack>
            <Button
              variant="text"
              onClick={() => openMenu('users')}
              sx={{ mt: 2, px: 0, minHeight: 44, flexShrink: 0, alignSelf: 'flex-start', fontSize: TYPE.body }}
              data-testid="home-add-player"
            >
              + Add Household Player
            </Button>
          </Box>
          </Box>
          ) : null}
        </Box>
      </Stack>
      <MediaReviewsDialog
        open={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
        mediaId={currentTitle?.mediaId}
        mediaName={titleName}
        testIdPrefix="home-title-reviews"
      />
      <SafetyStopConfirmDialog open={stopOpen} targetLabel={machineName} onCancel={() => setStopOpen(false)} onConfirm={stopMachine} />
      <Dialog open={releaseOpen} onClose={() => setReleaseOpen(false)} aria-labelledby="home-release-title">
        <DialogTitle id="home-release-title">Release the safety stop?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            The treadmill can move again once the stop is released. Check that the Player is safe and the deck is clear first.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReleaseOpen(false)} sx={{ minHeight: 44 }}>Cancel</Button>
          <Button
            color="success"
            variant="contained"
            sx={{ minHeight: 44 }}
            data-testid="home-release-confirm"
            onClick={() => {
              setReleaseOpen(false)
              commands.ask(instanceId, { type: 'safety-start' }, { machineName })
            }}
          >
            Release stop
          </Button>
        </DialogActions>
      </Dialog>
    </PageScaffold>
  )
}
