import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import {
  getVenue,
  getVenueAvailability,
  listIncidents,
  listSessions,
  listUsers,
  sendMachineCommand,
  getMachineLive,
} from '../../api/cloud'
import { useVenue } from '../../session/VenueContext'
import {
  buildVenueBoard,
  healthLabel,
  hoursLine,
  venueCalendarDate,
  venueZoneLabel,
} from './venueDashboard'

function openMenu(id) {
  window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: id }))
}

function Stat({ label, value, testId }) {
  return (
    <Box
      data-testid={testId}
      sx={{
        minWidth: 120,
        px: 1.75,
        py: 1.25,
        borderRadius: 1,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.default',
      }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{label}</Typography>
      <Typography variant="h5" sx={{ fontWeight: 700, lineHeight: 1.2 }}>{value}</Typography>
    </Box>
  )
}

function activityChip(activity) {
  if (activity === 'playing') return { label: 'Playing', color: 'success' }
  if (activity === 'checked-in') return { label: 'Checked in', color: 'info' }
  if (activity === 'booked' || activity === 'upcoming') return { label: 'Booked', color: 'primary' }
  return { label: 'Open', color: 'default' }
}

export default function VenueDashboardPage() {
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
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
    const [availability, people, played, reports] = await Promise.all([
      getVenueAvailability(venueId, date),
      listUsers(),
      listSessions({ venueId, limit: 100 }),
      listIncidents({ venueId }),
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
      now,
      timeZone,
    }))
    setZone(venueZoneLabel(timeZone, now))
    setHours(availability.error ? '' : hoursLine(availability.data, timeZone))
    setBookNote(availability.error ? "Today's book could not be loaded. The machines are still listed." : '')
    setError('')
    setLoading(false)
  }, [venueCtx, venueId])

  useEffect(() => {
    load()
  }, [load, reloadKey])

  useEffect(() => {
    const timer = setInterval(() => setReloadKey((value) => value + 1), 10000)
    return () => clearInterval(timer)
  }, [])

  const remoteStop = async (instanceId) => {
    setStopping(instanceId)
    setCommandNote('')
    const result = await sendMachineCommand(venueId, instanceId, { type: 'safety-stop' })
    setStopping('')
    setCommandNote(result.error || 'Safety stop sent. The machine applies it on its next ping.')
    if (!result.error) setReloadKey((value) => value + 1)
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

  const sendService = async (type) => {
    const name = live?.machine?.services?.[0]?.serviceName
    if (!selectedId || !name) return
    const result = await sendMachineCommand(venueId, selectedId, { type, serviceName: name })
    setCommandNote(result.error || `${type} sent for ${name}.`)
  }

  const savePing = async () => {
    if (!selectedId) return
    const seconds = Number(pingDraft)
    const result = await sendMachineCommand(venueId, selectedId, {
      type: 'config-patch',
      patch: { 'device cloud': { telemetry_ping_interval_seconds: seconds } },
    })
    setCommandNote(result.error || 'Ping interval sent. The machine writes it when it is not in a session.')
  }

  return (
    <PageScaffold
      title="Venue dashboard"
      description="Every Bandit at this venue, who is on it, and whether its cloud link is up. Safety Stop is sent through that link."
    >
      <Stack spacing={2} data-testid="venue-dashboard">
        {zone ? (
          <Typography variant="body2" color="text.secondary" data-testid="venue-dashboard-zone">
            {hours ? `${hours}. ` : ''}Times are {zone}.
          </Typography>
        ) : null}
        {loading && !board ? <CircularProgress size={24} /> : null}
        {error ? <Alert severity="error">{error}</Alert> : null}
        {bookNote ? <Alert severity="warning">{bookNote}</Alert> : null}
        {commandNote ? <Alert severity="info" data-testid="venue-command-note">{commandNote}</Alert> : null}
        {board ? (
          <>
            <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap">
              <Stat label="Machines" value={board.machineCount} testId="venue-stat-machines" />
              <Stat label="Playing" value={board.playing} testId="venue-stat-playing" />
              <Stat label="On the book" value={board.onTheBook} testId="venue-stat-book" />
              <Stat label="Need attention" value={board.attention} testId="venue-stat-attention" />
              {board.openIncidents ? <Stat label="Open incidents" value={board.openIncidents} testId="venue-stat-incidents" /> : null}
            </Stack>
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
              <Button variant="outlined" onClick={() => openMenu('reservations')} sx={{ minHeight: 44 }} data-testid="venue-open-reservations">
                Today&apos;s book
              </Button>
              <Button variant="outlined" onClick={() => openMenu('venue-machines')} sx={{ minHeight: 44 }} data-testid="venue-open-machines">
                Names and addresses
              </Button>
              <Button variant="text" onClick={() => setReloadKey((value) => value + 1)} sx={{ minHeight: 44 }} data-testid="venue-dashboard-refresh">
                Refresh
              </Button>
            </Stack>
            {!board.cards.length ? (
              <Alert severity="info" data-testid="venue-dashboard-empty">
                No machines at this venue yet. A machine shows up here after it is assigned to the venue and connects to the cloud.
                <Box sx={{ mt: 1 }}>
                  <Button variant="contained" onClick={() => openMenu('venue-machines')} sx={{ minHeight: 44 }}>
                    Add a machine
                  </Button>
                </Box>
              </Alert>
            ) : (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                  gap: 1.5,
                }}
              >
                {board.cards.map((card) => {
                  const chip = activityChip(card.activity)
                  const live = liveById[card.instanceId] || {}
                  const linkUp = live.linkUp === true
                  return (
                    <Box
                      key={card.instanceId}
                      component="article"
                      data-testid={`venue-machine-${card.instanceId}`}
                      sx={{
                        p: 2,
                        borderRadius: 1,
                        border: '1px solid',
                        borderColor: 'divider',
                        borderLeftWidth: 4,
                        borderLeftColor: live.safetyLatched
                          ? 'error.main'
                          : (card.activity === 'playing' ? 'success.main' : (linkUp ? 'primary.main' : 'warning.main')),
                        bgcolor: 'background.default',
                      }}
                    >
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between', mb: 1 }}>
                        <Typography component="h3" variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                          {card.displayName}
                        </Typography>
                        <Chip size="small" label={live.safetyLatched ? 'Safety stop' : chip.label} color={live.safetyLatched ? 'error' : chip.color} />
                      </Stack>
                      <Typography variant="body1" sx={{ mb: 1 }}>{card.headline}</Typography>
                      <Stack spacing={0.5} sx={{ mb: 1.5 }}>
                        <Typography variant="body2" color="text.secondary" data-testid={`venue-link-${card.instanceId}`}>
                          {linkUp
                            ? `Link up${live.treadmillState ? ` · ${live.treadmillState}` : ''}`
                            : 'Machine link is down. Remote stop is unavailable.'}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {healthLabel(card.healthState)}{card.heardFrom ? `. ${card.heardFrom}` : ''}
                        </Typography>
                        {card.noShowCount ? (
                          <Typography variant="body2" color="text.secondary">
                            {card.noShowCount === 1 ? '1 no-show today' : `${card.noShowCount} no-shows today`}
                          </Typography>
                        ) : null}
                      </Stack>
                      {card.bookings.length ? (
                        <Stack spacing={0.25} sx={{ mb: 1.5 }} data-testid={`venue-bookings-${card.instanceId}`}>
                          {card.bookings.map((booking) => (
                            <Typography key={booking.slotId || `${booking.time}-${booking.name}`} variant="body2">
                              {booking.time} · {booking.name}
                              {booking.status === 'checked_in' ? ' · checked in' : ''}
                            </Typography>
                          ))}
                        </Stack>
                      ) : null}
                      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                        <Button
                          variant="contained"
                          color="error"
                          disabled={!linkUp || stopping === card.instanceId}
                          onClick={() => remoteStop(card.instanceId)}
                          sx={{ minHeight: 44 }}
                          data-testid={`venue-safety-stop-${card.instanceId}`}
                        >
                          {stopping === card.instanceId ? 'Sending stop' : 'Safety stop'}
                        </Button>
                        <Button variant="outlined" onClick={() => setSelectedId(card.instanceId)} sx={{ minHeight: 44 }} data-testid={`venue-open-machine-${card.instanceId}`}>
                          Machine
                        </Button>
                      </Stack>
                    </Box>
                  )
                })}
              </Box>
            )}
            {selectedId && live?.machine ? (
              <Stack spacing={1} data-testid="machine-detail" sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                <Typography component="h3" variant="h6">{live.machine.displayName}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {live.machine.linkUp ? `Link up · snapshots every ${live.snapshotIntervalSeconds || 10}s` : 'Link down'}
                  {live.machine.treadmillState ? ` · ${live.machine.treadmillState}` : ''}
                </Typography>
                <Typography variant="body2">Safety events</Typography>
                <Stack data-testid="machine-events">
                  {(live.transitions || []).length ? live.transitions.map((item) => (
                    <Typography key={`${item.at}-${item.seq}`} variant="body2">
                      {item.at} · {item.treadmillState}{item.safetyLatched ? ' · safety stop' : ''}
                    </Typography>
                  )) : <Typography variant="body2" color="text.secondary">No safety transitions yet.</Typography>}
                </Stack>
                <Typography variant="body2">Services</Typography>
                <Stack data-testid="machine-services">
                  {(live.machine.services || []).map((service) => (
                    <Typography key={service.serviceName} variant="body2">
                      {service.serviceName} · {service.running ? 'running' : 'stopped'}
                    </Typography>
                  ))}
                </Stack>
                <Stack direction="row" spacing={1}>
                  <Button sx={{ minHeight: 44 }} disabled={!live.machine.services?.length} onClick={() => sendService('service-restart')}>Restart first service</Button>
                </Stack>
                <TextField
                  label="Telemetry ping seconds"
                  value={pingDraft}
                  onChange={(event) => setPingDraft(event.target.value)}
                  inputProps={{ 'data-testid': 'machine-ping-interval' }}
                />
                <Button variant="contained" onClick={savePing} sx={{ minHeight: 44, alignSelf: 'flex-start' }} data-testid="machine-ping-save">
                  Save ping interval
                </Button>
              </Stack>
            ) : null}
          </>
        ) : null}
      </Stack>
    </PageScaffold>
  )
}
