import React, { useEffect, useMemo, useState } from 'react'
import {
  Card,
  CardContent,
  Typography,
  Grid,
  Box,
  Chip,
  Alert,
  CircularProgress,
  Button,
  Stack,
  Divider,
} from '@mui/material'
import RefreshIcon from '@mui/icons-material/Refresh'
import { getSession, getSessionTimeline } from '../../../../api/cloud'
import { getTelemetryCurrent } from '../services/api'
import { useVenue } from '../../../../session/VenueContext'
import { formatVenueTime } from '../../venueDashboard'
import { sessionElapsedSec, titleIntervalsForTimeline } from '../dashboardStatus'

function reported(value) {
  if (value == null || value === '') return 'Not reported'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}

function formatAbsoluteTime(value, timeZone) {
  if (value == null || value === '') return 'Not reported'
  const parsed = typeof value === 'number' ? value : Date.parse(String(value))
  if (!Number.isFinite(parsed)) return reported(value)
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timeZone || 'UTC',
  }).format(new Date(parsed))
}

/**
 * SW-099, FR-SW-CLOUD-004. A live link needs no day pass. Otherwise show the pass the machine
 * reported, and say so plainly when it reported none: never claim a link that is down.
 */
export function formatDayPass(session, machine, timeZone) {
  if (machine?.linkUp === true) return 'Cloud Connected (Live)'
  const expiry = session?.dayPassExpiresAt || session?.dayPassValidUntil || session?.dayPassUntil || ''
  if (expiry) {
    const timeLabel = formatVenueTime(expiry, timeZone)
    return `Valid until ${timeLabel || formatAbsoluteTime(expiry, timeZone)}`
  }
  if (session?.dayPassValid === true) return 'Valid'
  if (session?.dayPassValid === false) return 'Expired'
  return 'No day pass reported'
}

const SPEED_LIMIT_SOURCES = {
  machine: 'machine maximum',
  model: 'model maximum',
  venue: 'venue setting',
  player: "Player's comfort limit",
}

/** FR-SW-CFG-012: the tread speed limit for this session, and the setting it came from. */
export function speedLimitLabel(session) {
  const mps = Number(session?.speedLimitMps)
  if (!session?.active || !(mps > 0)) return 'No session'
  const mph = (mps * 2.236936).toFixed(1)
  const source = SPEED_LIMIT_SOURCES[session.speedLimitSource]
  return `${mps.toFixed(1)} m/s (${mph} mph)${source ? ` · ${source}` : ''}`
}

/**
 * SW-099, FR-SW-SAFE-011. The machine reports the adult who started the session from the console;
 * the cloud session keeps the same name. Solo mode is shown only when the session says so.
 */
export function formatSupervision(session, cloudSession = null) {
  if (session?.soloMode === true || session?.soloModeEnabled === true || session?.supervision === 'solo') {
    return 'Solo Mode Enabled'
  }
  const supervisor = session?.supervisedBy || cloudSession?.supervisedBy || ''
  if (supervisor) return `Supervised by ${supervisor}`
  if (session?.active !== true) return 'No session'
  return 'Not reported'
}

function modeFacts(profile, machine, cloudSession = null) {
  const session = machine?.playerSession && typeof machine.playerSession === 'object' ? machine.playerSession : {}
  const name = session.displayName || machine?.playerName || ''
  const title = session.mediaId || session.titleName || ''
  if (profile === 'home') {
    return [
      ['Household member', name],
      ['Supervision', formatSupervision(session, cloudSession)],
      ['Day pass', formatDayPass(session, machine, machine?.timezone)],
    ]
  }
  if (profile === 'theme_park') {
    const minutes = Number(session.cycleSeconds)
    const length = Number.isFinite(minutes) && minutes > 0 ? `${Math.round(minutes / 60)} min` : ''
    const ends = session.cycleEndsAt ? formatAbsoluteTime(session.cycleEndsAt, machine?.timezone) : ''
    const cycle = length && ends && ends !== 'Not reported'
      ? `${length} · ends ${ends}`
      : (length ? `${length} cycle` : ends)
    return [
      ['Dispatch cycle', cycle],
      ['Rider', name || 'Anonymous'],
      ['Height gate', session.heightGate || session.ageAttested],
    ]
  }
  if (profile === 'training') {
    return [
      ['Trainee', session.userId || name],
      ['Cohort', session.cohortId || session.cohortBlock],
      ['Checkpoints', Array.isArray(session.checkpoints) ? session.checkpoints.join(', ') : session.checkpoints],
    ]
  }
  return [
    ['Reservation', session.reservationId || session.slotId],
    ['Group', session.groupId || session.groupBookingId || 'Solo'],
    ['Check-in', session.checkedInAt || cloudSession?.checkInTime
      ? formatAbsoluteTime(session.checkedInAt || cloudSession.checkInTime, machine?.timezone)
      : ''],
    ['Title', title],
    ['Title started', session.titleStartedAt || session.startedAt],
    ['Title stopped', session.titleStoppedAt],
  ]
}

const MAX_CONSECUTIVE_FAILURES = 5

const UserStatusMap = {
  0: { label: 'Stopped', color: 'default' },
  1: { label: 'Operating', color: 'success' },
  2: { label: 'Fall Detected', color: 'error' },
  3: { label: 'Present', color: 'info' },
  4: { label: 'None', color: 'default' },
}

function UserTab({ live }) {
  const venueCtx = useVenue()
  const profile = venueCtx?.venue?.policyProfile || 'booking'
  const timeZone = venueCtx?.venue?.timezone || 'UTC'
  const machine = live?.machine && typeof live.machine === 'object' ? live.machine : null
  const deviceSession = machine?.playerSession && typeof machine?.playerSession === 'object' ? machine.playerSession : {}
  const sessionId = deviceSession.sessionId || ''
  const [userState, setUserState] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [apiConnected, setApiConnected] = useState(true)
  const [consecutiveFailures, setConsecutiveFailures] = useState(0)
  const [cloudSession, setCloudSession] = useState(null)
  const [timeline, setTimeline] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const fetchUserStatus = async () => {
    const { data, error: fetchError, noContent } = await getTelemetryCurrent()
    if (fetchError) {
      console.error('UserTab fetch error:', fetchError)
      setConsecutiveFailures(prev => {
        const newCount = prev + 1
        if (newCount >= MAX_CONSECUTIVE_FAILURES) {
          setApiConnected(false)
          setError(fetchError)
        }
        return newCount
      })
    } else if (noContent) {
      // Server returned 204 - no data yet, not an error
      console.debug('UserTab: Waiting for telemetry data...')
    } else if (data?.user) {
      console.debug('UserTab received data:', data.user)
      // Compute speed from velocity magnitude
      const velX = data.user.vel?.x || 0
      const velY = data.user.vel?.y || 0
      const computedSpeed = Math.sqrt(velX * velX + velY * velY)
      
      // Map telemetry user data to expected format
      setUserState({
        userPosition: data.user.pos,
        userVelocity: data.user.vel,
        userFacingDirection: data.user.facing,
        userSpeed: computedSpeed,
        virtualSpeed: computedSpeed,
        userStatus: data.user.status,
        distanceFromCenter: data.user.dist,
        timestamp: data.ts
      })
      setError(null)
      setConsecutiveFailures(0)
      setApiConnected(true)
    } else {
      console.warn('UserTab: Got response but no user data:', data)
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchUserStatus()
    const interval = setInterval(fetchUserStatus, 1000) // Update every second
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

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

  // Hooks must run every render — never after the loading / offline early returns (React #310).
  const statusInfo = UserStatusMap[userState?.userStatus] || UserStatusMap[4]
  const machineWithZone = machine ? { ...machine, timezone: timeZone } : null
  const facts = modeFacts(profile, machineWithZone, cloudSession)
  const leftCardTitle = profile === 'home'
    ? 'Household'
    : profile === 'theme_park'
      ? 'Cycle & Dispatch'
      : profile === 'training'
        ? 'Cohort & Trainee'
        : 'Reservation & Group'
  const elapsedSec = sessionElapsedSec(deviceSession, cloudSession, nowMs)
  const intervals = useMemo(() => {
    if (!timeline || elapsedSec == null) return []
    return titleIntervalsForTimeline(timeline, elapsedSec)
  }, [timeline, elapsedSec])
  const activeSessionLabel = sessionId || cloudSession?.sessionId || 'Not reported'
  const startLabel = cloudSession?.startTime
    ? formatAbsoluteTime(cloudSession.startTime, timeZone)
    : formatAbsoluteTime(deviceSession.startedAt, timeZone)
  const checkInLabel = cloudSession?.checkInTime
    ? formatAbsoluteTime(cloudSession.checkInTime, timeZone)
    : formatAbsoluteTime(deviceSession.checkedInAt, timeZone)

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="300px">
        <CircularProgress />
      </Box>
    )
  }

  if (!apiConnected) {
    return (
      <Box display="flex" flexDirection="column" justifyContent="center" alignItems="center" minHeight="300px" gap={2}>
        <Alert severity="error" sx={{ maxWidth: 500 }}>
          <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
            Connection Lost
          </Typography>
          <Typography variant="body2">
            Unable to connect to Bandit Arena API. Please ensure the bandit_arena service is running.
          </Typography>
        </Alert>
        <Button 
          variant="contained" 
          onClick={() => {
            setConsecutiveFailures(0)
            setApiConnected(true)
            fetchUserStatus()
          }} 
          startIcon={<RefreshIcon />}
        >
          Retry Connection
        </Button>
      </Box>
    )
  }

  return (
    <Grid container spacing={3}>
      <Grid item xs={12} md={6}>
        <Card data-testid="machine-user-mode">
          <CardContent>
            <Typography variant="h6" gutterBottom>
              {leftCardTitle}
            </Typography>
            {facts.map(([label, value]) => (
              <Box key={label} sx={{ mt: 1.5 }}>
                <Typography variant="body2" color="text.secondary">{label}</Typography>
                <Typography variant="h6">{reported(value)}</Typography>
              </Box>
            ))}
          </CardContent>
        </Card>
      </Grid>
      <Grid item xs={12} md={6}>
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              On the tread
            </Typography>
            <Chip label={statusInfo.label} color={statusInfo.color} sx={{ mb: 2 }} />
            <Typography variant="body2" color="text.secondary">Speed</Typography>
            <Typography variant="h5">{userState?.userSpeed?.toFixed(2) || '0.00'} m/s</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Speed limit</Typography>
            <Typography variant="h6" data-testid="machine-user-speed-limit">{speedLimitLabel(machine?.playerSession)}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Position</Typography>
            <Typography variant="h6">
              {userState?.userPosition?.x?.toFixed(2) || '0.00'} m, {userState?.userPosition?.y?.toFixed(2) || '0.00'} m
            </Typography>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
              Session & Royalty Intervals
            </Typography>
            <Stack spacing={1.25} data-testid="machine-user-session-intervals">
              <Box>
                <Typography variant="body2" color="text.secondary">Session ID</Typography>
                <Typography variant="body1" sx={{ fontFamily: 'monospace' }}>{activeSessionLabel}</Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">Check-in timestamp</Typography>
                <Typography variant="body1">{checkInLabel}</Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">Start timestamp</Typography>
                <Typography variant="body1">{startLabel}</Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
                  title.started / title.stopped
                </Typography>
                {intervals.length ? (
                  <Stack spacing={0.75}>
                    {intervals.map((interval, index) => (
                      <Box
                        key={`${interval.mediaId || 'media'}-${interval.startTime}-${interval.endTime}-${index}`}
                        sx={{
                          px: 1.25,
                          py: 1,
                          borderRadius: 1,
                          bgcolor: 'action.hover',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {interval.mediaId || 'Unknown title'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          title.started {Number(interval.startTime || 0).toFixed(0)}s {'->'} title.stopped {Number(interval.endTime || 0).toFixed(0)}s
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No title interval events reported for this session yet.
                  </Typography>
                )}
              </Box>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  )
}

export default UserTab
