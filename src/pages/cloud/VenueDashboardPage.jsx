import React, { useCallback, useEffect, useState } from 'react'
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
  TextField,
  Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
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
import { treadmillStateInfo } from '../../device/treadmillState'
import {
  buildVenueBoard,
  commandLabel,
  healthLabel,
  hoursLine,
  serviceActions,
  serviceLabel,
  stopNeedsConfirm,
  venueCalendarDate,
  venueZoneLabel,
} from './venueDashboard'

const SERVICE_ACTION_LABEL = {
  'service-start': 'Start',
  'service-stop': 'Stop',
  'service-restart': 'Restart',
}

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
  return { label: 'Available', color: 'default' }
}

export default function VenueDashboardPage() {
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  // The API takes Safety Stop and Start from Front Desk up; service commands and live detail from venue admins up.
  const canStop = caps.frontDesk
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
  const [startConfirmId, setStartConfirmId] = useState('')
  const [serviceBusy, setServiceBusy] = useState('')
  const [stopConfirm, setStopConfirm] = useState(null)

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
      canControl ? listSessions({ venueId, limit: 100 }) : Promise.resolve({ data: null }),
      canControl ? listIncidents({ venueId }) : Promise.resolve({ data: null }),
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
  }, [canControl, venueCtx, venueId])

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

  const remoteStart = async (instanceId) => {
    setStartConfirmId('')
    setStarting(instanceId)
    setCommandNote('')
    const result = await sendMachineCommand(venueId, instanceId, { type: 'safety-start' })
    setStarting('')
    setCommandNote(result.error || 'Safety start sent. The machine releases the stop on its next ping.')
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

  const sendService = async (type, name) => {
    setStopConfirm(null)
    if (!selectedId || !name) return
    setServiceBusy(name)
    const result = await sendMachineCommand(venueId, selectedId, { type, serviceName: name })
    setServiceBusy('')
    setCommandNote(result.error || `${SERVICE_ACTION_LABEL[type]} sent for ${name}. The machine applies it on its next ping.`)
  }

  const requestService = (type, service) => {
    if (type === 'service-stop' && stopNeedsConfirm(service)) {
      setStopConfirm(service.serviceName)
      return
    }
    sendService(type, service.serviceName)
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
              {canControl ? (
                <Button variant="outlined" onClick={() => openMenu('venue-machines')} sx={{ minHeight: 44 }} data-testid="venue-open-machines">
                  Names and addresses
                </Button>
              ) : null}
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
                        <Chip
                          size="small"
                          variant="outlined"
                          label={live.safetyLatched ? 'Safety stop' : chip.label}
                          color={live.safetyLatched ? 'error' : chip.color}
                          data-testid={`venue-activity-${card.instanceId}`}
                        />
                      </Stack>
                      <Typography variant="body1" sx={{ mb: 1 }}>{card.headline}</Typography>
                      <Stack spacing={0.5} sx={{ mb: 1.5 }}>
                        <Typography variant="body2" color="text.secondary" data-testid={`venue-link-${card.instanceId}`}>
                          {linkUp
                            ? `Link up${live.treadmillState ? ` · ${treadmillStateInfo(live.treadmillState).label}` : ''}`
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
                      {canStop ? (
                        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                          {/* Like the machine's own Safety Stop: offered only while a session is running. */}
                          {linkUp && live.sessionActive === true && !live.safetyLatched ? (
                            <Button
                              variant="contained"
                              color="error"
                              disabled={stopping === card.instanceId}
                              onClick={() => remoteStop(card.instanceId)}
                              sx={{ minHeight: 44 }}
                              data-testid={`venue-safety-stop-${card.instanceId}`}
                            >
                              {stopping === card.instanceId ? 'Sending stop' : 'Safety stop'}
                            </Button>
                          ) : null}
                          {linkUp && live.safetyLatched ? (
                            <Button
                              variant="outlined"
                              color="success"
                              disabled={starting === card.instanceId}
                              onClick={() => setStartConfirmId(card.instanceId)}
                              sx={{ minHeight: 44 }}
                              data-testid={`venue-safety-start-${card.instanceId}`}
                            >
                              {starting === card.instanceId ? 'Sending start' : 'Safety start'}
                            </Button>
                          ) : null}
                          {canControl ? (
                            <Button variant="outlined" onClick={() => setSelectedId(card.instanceId)} sx={{ minHeight: 44 }} data-testid={`venue-open-machine-${card.instanceId}`}>
                              Machine
                            </Button>
                          ) : null}
                        </Stack>
                      ) : (
                        <Typography variant="body2" color="text.secondary" data-testid={`venue-stop-local-${card.instanceId}`}>
                          Use the Safety Stop button at the top of this console, or the machine&apos;s emergency stop.
                        </Typography>
                      )}
                    </Box>
                  )
                })}
              </Box>
            )}
            {canControl && selectedId && live?.machine ? (
              <Stack spacing={1} data-testid="machine-detail" sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                <Typography component="h3" variant="h6">{live.machine.displayName}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {live.machine.linkUp ? `Link up · snapshots every ${live.snapshotIntervalSeconds || 10}s` : 'Link down'}
                  {live.machine.treadmillState ? ` · ${treadmillStateInfo(live.machine.treadmillState).label}` : ''}
                </Typography>
                <Typography variant="body2">Safety events</Typography>
                <Stack data-testid="machine-events">
                  {(live.transitions || []).length ? live.transitions.map((item) => (
                    <Typography key={`${item.at}-${item.seq}`} variant="body2">
                      {item.at} · {treadmillStateInfo(item.treadmillState).label}{item.safetyLatched ? ' · safety stop' : ''}
                    </Typography>
                  )) : <Typography variant="body2" color="text.secondary">No safety transitions yet.</Typography>}
                </Stack>
                <Typography variant="body2">Services</Typography>
                <Stack data-testid="machine-services" spacing={0.5}>
                  {(live.machine.services || []).map((service) => (
                    <Stack
                      key={service.serviceName}
                      direction="row"
                      spacing={1}
                      useFlexGap
                      flexWrap="wrap"
                      sx={{ alignItems: 'center' }}
                      data-testid={`machine-service-${service.serviceName}`}
                    >
                      <Typography variant="body2" sx={{ minWidth: 220 }}>
                        {service.serviceName} · {serviceLabel(service)}
                        {service.restartCount ? ` · restarted ${service.restartCount}×` : ''}
                      </Typography>
                      {service.safetyCritical ? <Chip size="small" label="Safety-critical" color="warning" variant="outlined" /> : null}
                      {serviceActions(service).map((type) => (
                        <Button
                          key={type}
                          size="small"
                          color={type === 'service-stop' ? 'error' : 'primary'}
                          disabled={!live.machine.linkUp || serviceBusy === service.serviceName}
                          onClick={() => requestService(type, service)}
                          sx={{ minHeight: 36 }}
                          data-testid={`machine-service-${type}-${service.serviceName}`}
                        >
                          {SERVICE_ACTION_LABEL[type]}
                        </Button>
                      ))}
                    </Stack>
                  ))}
                </Stack>
                <Typography variant="body2">Recent commands</Typography>
                <Stack data-testid="machine-commands" spacing={0.5}>
                  {(live.commands || []).length ? live.commands.map((command) => {
                    const label = commandLabel(command)
                    return (
                      <Stack key={command.commandId} direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid={`machine-command-${command.commandId}`}>
                        <Chip size="small" variant="outlined" color={label.color} label={command.status || 'queued'} />
                        <Typography variant="body2">{command.requestedAt} · {label.text}</Typography>
                      </Stack>
                    )
                  }) : <Typography variant="body2" color="text.secondary">No remote commands yet.</Typography>}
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
      <Dialog open={Boolean(stopConfirm)} onClose={() => setStopConfirm(null)} aria-labelledby="service-stop-confirm-title">
        <DialogTitle id="service-stop-confirm-title">Stop {stopConfirm}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {stopConfirm} is safety-critical. Stopping it takes the machine out of supervised operation.
            Confirm only if nobody is on the machine and you intend to take it out of service.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStopConfirm(null)} sx={{ minHeight: 44 }}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => sendService('service-stop', stopConfirm)}
            sx={{ minHeight: 44 }}
            data-testid="service-stop-confirm"
          >
            Stop {stopConfirm}
          </Button>
        </DialogActions>
      </Dialog>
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
    </PageScaffold>
  )
}
