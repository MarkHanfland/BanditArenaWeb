import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Box, Chip, Stack, Typography } from '@mui/material'
import {
  getSession,
  getSessionTimeline,
  getTrainingBoard,
  listMedia,
  listPlayGroups,
  listReservations,
  listVenueMediaLibrary,
} from '../../../../api/cloud'
import SimulatedChip from '../../../../components/shared/SimulatedChip'
import { useVenue } from '../../../../session/VenueContext'
import {
  activePlaySeconds,
  buildDashboardStatus,
  playIsHeld,
  sessionElapsedSec,
} from '../dashboardStatus'
import { pillInk } from '../../liveQueue'

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

function matchingReservation(reservations, { reservationId, instanceId, nowMs }) {
  const rows = Array.isArray(reservations) ? reservations : []
  if (reservationId) {
    const hit = rows.find((row) => row.slotId === reservationId || row.reservationId === reservationId)
    if (hit) return hit
  }
  return rows.find((row) => {
    if (!instanceId || row.resourceId !== instanceId) return false
    if (row.status === 'cancelled' || row.status === 'no_show') return false
    const start = Date.parse(row.startTime || '')
    const end = Date.parse(row.endTime || '')
    return Number.isFinite(start) && Number.isFinite(end) && start <= nowMs && end >= nowMs
  }) || null
}

function namedGroup(groups, id) {
  if (!id) return ''
  const group = (groups || []).find((row) => row.groupId === id || row.id === id)
  return group?.name || group?.label || ''
}

export default function DashboardStatusBar({ live, treadmillState, party = null }) {
  const venueCtx = useVenue()
  const venue = venueCtx?.venue || null
  const profile = venue?.policyProfile || 'booking'
  const venueId = venue?.venueId || ''
  const machine = live?.machine && typeof live.machine === 'object' ? live.machine : {}
  const deviceSession = machine.playerSession && typeof machine.playerSession === 'object' ? machine.playerSession : {}
  const sessionId = deviceSession.sessionId || ''
  const instanceId = machine.instanceId || ''
  const now = useNow()
  const [cloudSession, setCloudSession] = useState(null)
  const [timeline, setTimeline] = useState(null)
  const [library, setLibrary] = useState([])
  const [reservations, setReservations] = useState([])
  const [groups, setGroups] = useState([])
  const [trainees, setTrainees] = useState([])
  const heldFromRef = useRef(null)

  useEffect(() => {
    heldFromRef.current = null
  }, [sessionId])

  useEffect(() => {
    if (!sessionId) {
      setCloudSession(null)
      setTimeline(null)
      return undefined
    }
    let cancelled = false
    let timelineBackoffUntil = 0
    const pull = async () => {
      const sessionRes = await getSession(sessionId)
      if (cancelled) return
      setCloudSession(sessionRes.data?.session || null)
      if (Date.now() < timelineBackoffUntil) return
      const timelineRes = await getSessionTimeline(sessionId)
      if (cancelled) return
      if (timelineRes.error) {
        // Gateway/timeout blips: keep last timeline and slow the poll so we do not Cognito-refresh-storm.
        timelineBackoffUntil = Date.now() + 30000
        return
      }
      setTimeline(timelineRes.data?.timeline || null)
    }
    pull()
    const timer = setInterval(pull, 5000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [sessionId])

  useEffect(() => {
    if (!venueId) {
      setLibrary([])
      return undefined
    }
    let cancelled = false
    Promise.all([
      listVenueMediaLibrary(venueId, { audience: 'player' }),
      listMedia(),
    ]).then(([venueLib, catalog]) => {
      if (cancelled) return
      const byId = new Map()
      for (const item of catalog.data?.media || catalog.data?.titles || []) {
        if (item?.mediaId) byId.set(item.mediaId, { ...item })
      }
      for (const entry of venueLib.data?.titles || venueLib.data?.media || []) {
        if (!entry?.mediaId) continue
        const existing = byId.get(entry.mediaId) || {}
        byId.set(entry.mediaId, {
          ...existing,
          ...entry,
          name: entry.name || existing.name,
          image: entry.image || entry.cover || existing.image || existing.cover,
        })
      }
      setLibrary(Array.from(byId.values()))
    })
    return () => {
      cancelled = true
    }
  }, [venueId])

  useEffect(() => {
    if (profile !== 'booking') {
      setReservations([])
      setGroups([])
      return undefined
    }
    let cancelled = false
    const pull = async () => {
      const [slots, playGroups] = await Promise.all([listReservations(), listPlayGroups()])
      if (cancelled) return
      setReservations(slots.data?.reservations || [])
      setGroups(playGroups.data?.groups || playGroups.data?.playGroups || [])
    }
    pull()
    const timer = setInterval(pull, 20000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [profile])

  useEffect(() => {
    if (profile !== 'training' || !venueId) {
      setTrainees([])
      return undefined
    }
    let cancelled = false
    const pull = async () => {
      const result = await getTrainingBoard(venueId)
      if (cancelled) return
      setTrainees(result.data?.board?.trainees || [])
    }
    pull()
    const timer = setInterval(pull, 20000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [profile, venueId])

  const active = deviceSession.active === true || cloudSession?.status === 'active'
  const elapsedSec = sessionElapsedSec(deviceSession, cloudSession, now)
  const held = playIsHeld({
    treadmillState,
    machineState: machine.treadmillState,
    safetyLatched: machine.safetyLatched === true,
    session: { ...deviceSession, ...cloudSession },
  })
  if (held && heldFromRef.current == null && elapsedSec != null) heldFromRef.current = elapsedSec
  if (!held) heldFromRef.current = null

  const reservationId = cloudSession?.reservationId || deviceSession.reservationId || ''
  const reservation = matchingReservation(reservations, { reservationId, instanceId, nowMs: now })
  const groupId = cloudSession?.groupSessionId
    || cloudSession?.groupBookingId
    || cloudSession?.playGroupId
    || reservation?.groupBookingId
    || reservation?.playGroupId
    || deviceSession.groupId
    || ''
  const trainee = trainees.find((row) => sessionId && row.sessionId === sessionId)
    || trainees.find((row) => row.userId && row.userId === (deviceSession.userId || cloudSession?.userId) && row.resourceId === instanceId)
    || null
  // Prefer the live Arena playerSession over the cloud session header — local title
  // switches can leave Dynamo out of date while the treadmill is already on new media.
  const deviceMediaId = typeof deviceSession.mediaId === 'string' ? deviceSession.mediaId.trim() : ''
  const deviceTitle = typeof deviceSession.titleName === 'string' && deviceSession.titleName.trim()
    ? deviceSession.titleName.trim()
    : (typeof deviceSession.mediaName === 'string' ? deviceSession.mediaName.trim() : '')
  const mediaId = deviceMediaId
    || (deviceTitle ? '' : (cloudSession?.mediaId || trainee?.mediaId || ''))
    || ''
  const media = library.find((item) => item.mediaId === mediaId || item.id === mediaId)
    || (deviceMediaId ? null : library.find((item) =>
      deviceTitle && (item.name === deviceTitle || item.title === deviceTitle)))
  const resolvedMediaId = mediaId || media?.mediaId || media?.id || ''
  const playSeconds = activePlaySeconds({
    timeline,
    mediaId: resolvedMediaId,
    elapsedSec,
    heldFromSec: held ? heldFromRef.current : null,
  })

  const rideId = venue?.lockedMediaId || ''
  const rideMedia = library.find((item) => item.mediaId === rideId || item.id === rideId) || null
  const status = useMemo(() => buildDashboardStatus({
    profile,
    active,
    playerName: deviceSession.displayName || machine.playerName || trainee?.displayName || '',
    reservationStart: reservation?.startTime || '',
    reservationEnd: reservation?.endTime || '',
    timeZone: venue?.timezone || '',
    groupId,
    groupName: namedGroup(groups, groupId) || reservation?.groupName || deviceSession.groupName || '',
    cycleElapsedSec: elapsedSec,
    partyLabel: party?.badge || '',
    partyColor: party?.color || '',
    venueTitle: profile === 'theme_park'
      ? (rideMedia?.title || rideMedia?.name || (rideId === 'media-demo-001' ? 'Alpine Trail Run' : ''))
      : '',
    venueImage: profile === 'theme_park' ? (rideMedia?.image || rideMedia?.cover || '') : '',
    cohortName: trainee?.cohortName || deviceSession.cohortName || cloudSession?.cohortName || '',
    mediaId: resolvedMediaId,
    mediaName: media?.name || media?.title || deviceTitle || trainee?.scenario || '',
    mediaImage: media?.image || media?.cover || '',
    playSeconds,
  }), [
    profile,
    active,
    deviceSession,
    machine.playerName,
    trainee,
    reservation,
    venue?.timezone,
    party,
    rideMedia,
    groupId,
    groups,
    elapsedSec,
    cloudSession,
    resolvedMediaId,
    media,
    deviceTitle,
    playSeconds,
  ])

  return (
    <Stack
      direction="row"
      spacing={3}
      useFlexGap
      flexWrap="wrap"
      alignItems="center"
      data-testid="machine-dashboard-status"
      sx={{ width: 'auto', maxWidth: '100%' }}
    >
      <Box data-testid="machine-current-player" sx={{ minWidth: 0, flex: '0 1 auto' }}>
        <Typography variant="caption" sx={{ color: '#666', fontWeight: 600, letterSpacing: 1, fontSize: '9px' }}>
          {profile === 'theme_park' ? 'CURRENT PARTY' : 'CURRENT PLAYER'}
        </Typography>
        <Stack direction="row" spacing={0.75} alignItems="center" useFlexGap flexWrap="wrap">
          {status.player.partyColor ? (
            <Chip
              size="small"
              label={status.player.primary}
              data-testid="machine-player-primary"
              sx={{
                height: 24,
                fontWeight: 700,
                bgcolor: status.player.partyColor,
                color: pillInk(status.player.partyColor),
                borderRadius: 999,
              }}
            />
          ) : (
            <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: '14px', lineHeight: 1.3 }} data-testid="machine-player-primary">
              {status.player.primary}
            </Typography>
          )}
          {status.player.badge ? (
            <Chip
              size="small"
              label={status.player.badge}
              data-testid="machine-group-badge"
              sx={{ height: 20, color: '#fff', borderColor: 'rgba(255,255,255,0.35)' }}
              variant="outlined"
            />
          ) : null}
          <SimulatedChip when={machine.simulated === true || cloudSession?.simulated === true} testId="machine-simulated" />
        </Stack>
        {status.player.secondary ? (
          <Typography variant="caption" sx={{ color: '#9aa', display: 'block' }} data-testid="machine-player-secondary">
            {status.player.secondary}
          </Typography>
        ) : null}
      </Box>
      <Box data-testid="machine-current-media" sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, flex: '0 1 auto' }}>
        <Box
          sx={{
            width: 64,
            height: 36,
            borderRadius: 0.5,
            overflow: 'hidden',
            flexShrink: 0,
            bgcolor: '#101418',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          {status.media.image ? (
            <Box component="img" src={status.media.image} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          ) : null}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" sx={{ color: '#666', fontWeight: 600, letterSpacing: 1, fontSize: '9px' }}>
            {profile === 'theme_park' ? 'CURRENT TITLE' : 'CURRENT MEDIA'}
          </Typography>
          <Stack direction="row" spacing={0.75} alignItems="center" useFlexGap flexWrap="wrap">
            <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: '14px', lineHeight: 1.3 }} data-testid="machine-media-title">
              {status.media.title}
            </Typography>
            {status.media.groupLocked ? (
              <Chip
                size="small"
                label="Group Locked"
                color="warning"
                data-testid="machine-group-locked"
                sx={{ height: 20 }}
              />
            ) : null}
          </Stack>
          {status.media.playLabel ? (
            <Typography variant="caption" sx={{ color: '#00e5ff', fontFamily: 'monospace', display: 'block' }} data-testid="machine-play-time">
              {status.media.playLabel}
            </Typography>
          ) : null}
        </Box>
      </Box>
    </Stack>
  )
}
