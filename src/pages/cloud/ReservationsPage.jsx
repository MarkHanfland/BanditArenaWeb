import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  FormControlLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import DarkDateField from '../../components/shared/DarkDateField'
import LoadingOverlay from '../../components/shared/LoadingOverlay'
import PageScaffold from '../../components/shared/PageScaffold'
import {
  bookReservation,
  sendLobbyHandoff,
  createUser,
  listMedia,
  cancelReservation,
  checkInReservation,
  extendReservation,
  releaseCalendarBlock,
  getVenue,
  getVenueAvailability,
  listPlayGroups,
  listSessions,
  listUsers,
  listVenueMediaLibrary,
  redeemSessionPass,
} from '../../api/cloud'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import { startOnMachine } from '../../session/machineStart'
import { useVenue } from '../../session/VenueContext'
import {
  addDays,
  bookingSlotMs,
  isPassCode,
  machineHealth,
  mergeLiveLink,
  compareMachineOrder,
  groupColor,
  needsReassign,
  nextOpenMoment,
  walkInPlan,
  openGaps,
  openMarkers,
  partyLabels,
  passFailureMessage,
  passPayload,
  deskReadiness,
  extendChoices,
  extendRoom,
  formatNotReady,
  playReadinessText,
  paymentLabel,
  PX_PER_MIN,
  reservationState,
  snapInGap,
  snapUpMs,
  startChoices,
  turnoverBuffers,
  waitingWalkIns,
  playerHint,
  waiverBadge,
  venueToday,
  zoneAbbreviation,
} from './frontDesk'
import MaintenanceBlockDialog from './MaintenanceBlockDialog'
import PassScanDialog from './PassScanDialog'
import GroupSessionsPanel from './GroupSessionsPanel'

const COLUMN_PX = PX_PER_MIN * 30
/** Width of an Open button on the timeline, with a gap after it. */
const OPEN_PX = 76
const OPEN_SPACING_MINUTES = (OPEN_PX + 4) / PX_PER_MIN
const LABEL_PX = 248
const ROW_PX = 64
const HEADER_PX = 50
const NOW_COLOR = '#26c6da'
const HATCH = 'repeating-linear-gradient(135deg, rgba(255,255,255,0.16) 0 5px, rgba(255,255,255,0.04) 5px 10px)'
const OFFLINE_HATCH = 'repeating-linear-gradient(135deg, rgba(229,83,75,0.24) 0 6px, rgba(229,83,75,0.06) 6px 12px)'
const DOT = { online: '#4caf50', warning: '#f2c94c', offline: '#e5534b' }
const BLOCK_STYLE = {
  reserved: { bg: '#3d4c63', border: '#8ea0bb' },
  active: { bg: '#1f7a45', border: '#49c07a' },
  playing: { bg: '#0f9a52', border: '#7dffa8' },
  finished: { bg: '#2c3136', border: '#5c656e' },
  no_show: { bg: '#6b342c', border: '#e07a68' },
  maintenance: { bg: '#5c4038', border: '#c4605a' },
}
function lengthLabel(minutes) {
  if (minutes === 60) return '1 hr'
  if (minutes === 90) return '1.5 hrs'
  if (minutes === 120) return '2 hrs'
  if (minutes % 60 === 0) return `${minutes / 60} hr`
  return `${minutes} min`
}

function lengthChoices(incrementMinutes, maxMinutes) {
  const step = Number(incrementMinutes) > 0 ? Number(incrementMinutes) : 30
  const cap = Math.max(Number(maxMinutes) || step, step)
  const out = []
  for (let minutes = step; minutes <= Math.min(cap, Math.max(step * 4, 120)); minutes += step) {
    out.push(minutes)
  }
  return out.length ? out : [step]
}

const LEGEND = [
  { label: 'Booked', swatch: { bgcolor: BLOCK_STYLE.reserved.bg } },
  { label: 'Checked in', swatch: { bgcolor: BLOCK_STYLE.active.bg } },
  { label: 'Playing', swatch: { bgcolor: BLOCK_STYLE.playing.bg } },
  { label: 'Finished', swatch: { bgcolor: BLOCK_STYLE.finished.bg } },
  { label: 'No-show', swatch: { bgcolor: BLOCK_STYLE.no_show.bg } },
  { label: 'Turnover Window (Configured)', swatch: { backgroundImage: HATCH, bgcolor: '#3a3f45' } },
  { label: 'Maintenance', swatch: { backgroundImage: HATCH, bgcolor: BLOCK_STYLE.maintenance.bg } },
]

function columnsFrom(open, close, incrementMinutes = 30) {
  const start = Date.parse(open || '')
  const end = Date.parse(close || '')
  const step = bookingSlotMs(incrementMinutes)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return []
  const columns = []
  for (let cursor = start; cursor + step <= end; cursor += step) {
    columns.push({
      startTime: new Date(cursor).toISOString(),
      endTime: new Date(cursor + step).toISOString(),
    })
  }
  return columns
}

function clockFace(iso, timezone) {
  const ms = Date.parse(iso || '')
  if (!Number.isFinite(ms)) return { label: '', period: '' }
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h12',
    timeZone: timezone || undefined,
  }).formatToParts(new Date(ms))
  const hour = parts.find((part) => part.type === 'hour')?.value || ''
  const minute = parts.find((part) => part.type === 'minute')?.value || '00'
  const period = (parts.find((part) => part.type === 'dayPeriod')?.value || '').toUpperCase()
  return { label: `${hour}:${minute}`, period }
}

const timeOfDay = (iso, timezone) => {
  const face = clockFace(iso, timezone)
  return face.period ? `${face.label} ${face.period}` : face.label
}
const timeRange = (start, end, timezone) => `${timeOfDay(start, timezone)} – ${timeOfDay(end, timezone)}`

function remainingLabel(endIso, nowMs) {
  const left = Date.parse(endIso) - nowMs
  if (!Number.isFinite(left) || left <= 0) return ''
  const total = Math.round(left / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function configuredTurnoverSeconds(grid, venue) {
  const sources = [grid, venue]
  for (const source of sources) {
    if (!source || source.turnoverMinutes == null || source.turnoverMinutes === '') continue
    const minutes = Number(source.turnoverMinutes)
    if (Number.isFinite(minutes) && minutes >= 0) return Math.round(minutes * 60)
  }
  return 5 * 60
}

function bufferCaption(grid, venue) {
  const sec = configuredTurnoverSeconds(grid, venue)
  if (sec <= 0) return 'Turnover Window: none (Configurable)'
  if (sec % 60 === 0) return `Turnover Window: ${sec / 60} min (Configurable)`
  const minutes = Math.floor(sec / 60)
  const rest = sec % 60
  return `Turnover Window: ${minutes}m ${rest}s (Configurable)`
}

function formatVenueDate(iso, timezone) {
  const ms = Date.parse(iso || '')
  if (!Number.isFinite(ms)) return ''
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: timezone || undefined,
    }).format(new Date(ms))
  } catch {
    return new Date(ms).toLocaleDateString()
  }
}

/** Where an interval sits on a machine's track, clipped to the opening hours. */
function spanPx(startIso, endIso, openMs, closeMs) {
  const start = Math.max(Date.parse(startIso), openMs)
  const end = Math.min(Date.parse(endIso), closeMs)
  if (!(end > start)) return null
  return { left: ((start - openMs) / 60000) * PX_PER_MIN, width: ((end - start) / 60000) * PX_PER_MIN }
}

function Legend() {
  return (
    <Box
      data-testid="reservation-legend"
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        columnGap: 2,
        rowGap: 0.5,
        px: 1.5,
        py: 1,
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 1,
        maxWidth: 760,
      }}
    >
      {LEGEND.map((item) => (
        <Stack key={item.label} direction="row" spacing={0.75} alignItems="center">
          <Box sx={{ width: 14, height: 14, borderRadius: '3px', flexShrink: 0, ...item.swatch }} />
          <Typography variant="body2">{item.label}</Typography>
        </Stack>
      ))}
    </Box>
  )
}

function machineTitle(machine) {
  return String(machine?.displayName || machine?.instanceId || '').replace(/\s+[-–]\s+/, ' · ')
}

function MachineLabel({ machine, health }) {
  const caption = [health.label, health.note].filter(Boolean).join(' — ')
  const title = machineTitle(machine)
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" spacing={0.75} alignItems="center">
        <Typography variant="body2" noWrap title={title} sx={{ fontWeight: 500 }}>{title}</Typography>
        {DOT[health.tone] && (
          <Box
            data-testid={`reservation-machine-dot-${machine.instanceId}`}
            data-tone={health.tone}
            sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: DOT[health.tone], flexShrink: 0 }}
          />
        )}
      </Stack>
      {caption && (
        <Typography
          variant="caption"
          data-testid={`reservation-machine-status-${machine.instanceId}`}
          sx={{ display: 'block', lineHeight: 1.2, color: health.tone === 'online' ? 'text.secondary' : DOT[health.tone] || 'text.secondary' }}
        >
          {caption}
        </Typography>
      )}
    </Box>
  )
}

function emailSentence(results) {
  const notes = (results || []).map((result) => result?.data?.notification).filter(Boolean)
  const sent = (note) => note.status === 'sent' || note.status === 'queued' || note.status === 'delivered'
  if (!notes.length) return 'The reservation is saved. The confirmation was not returned.'
  const texted = notes.some((note) => note.channel === 'sms' || note.sms === 'sent' || note.sms === 'queued' || note.sms === 'delivered')
  const mailed = notes.some((note) => note.channel !== 'sms' && sent(note))
  if (notes.every(sent)) {
    if (mailed && texted) return 'A confirmation email and a text with the prep link have been sent.'
    if (texted && !mailed) return 'A text with the prep link has been sent.'
    return notes.length > 1
      ? 'A confirmation email with the prep link has been sent to each player.'
      : 'A confirmation email with the prep link has been sent.'
  }
  if (!notes.some(sent)) return 'The confirmation could not be sent.'
  return 'A confirmation was sent for some players and could not be sent for the others.'
}

function PrepQr({ url }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    let cancelled = false
    import('qrcode').then((QRCode) => QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then((markup) => {
      if (!cancelled) setSvg(markup)
    })).catch(() => {})
    return () => { cancelled = true }
  }, [url])
  if (!url) return null
  return (
    <Stack spacing={0.5} alignItems="center">
      {svg
        ? <Box sx={{ width: 180, bgcolor: '#fff', p: 1, '& svg': { display: 'block', width: '100%', height: 'auto' } }} dangerouslySetInnerHTML={{ __html: svg }} />
        : <Typography variant="caption">{url}</Typography>}
      <Typography variant="caption" color="text.secondary">Scan to prepare. No password.</Typography>
    </Stack>
  )
}

function PlayerField({ label, users, value, onChange, testId, venueId, onCreated, recent = [], exclude = [] }) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [creating, setCreating] = useState(false)
  const [guest, setGuest] = useState({ first: '', last: '', email: '', phone: '', dob: '' })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim().toLowerCase()), 200)
    return () => clearTimeout(timer)
  }, [query])
  const taken = useMemo(() => new Set(exclude.filter((id) => id && id !== value)), [exclude, value])
  const selected = users.find((person) => person.userId === value) || null
  const ready = debounced.length >= 2
  const matches = useMemo(() => {
    if (!ready) return []
    return users
      .filter((person) => !taken.has(person.userId))
      .filter((person) => [person.name, person.email, person.phone, person.userId].filter(Boolean).join(' ').toLowerCase().includes(debounced))
      .slice(0, 8)
  }, [users, debounced, ready, taken])
  const badge = waiverBadge(selected)
  const saveGuest = async () => {
    const name = `${guest.first} ${guest.last}`.trim()
    if (!guest.first.trim() || (!guest.email.trim() && !guest.phone.trim()) || !guest.dob) {
      setNote('First name, date of birth, and an email or a mobile number are required.')
      return
    }
    setBusy(true)
    setNote('')
    const result = await createUser({
      name,
      email: guest.email.trim(),
      phone: guest.phone.trim(),
      dateOfBirth: guest.dob,
      venueId,
      enrollmentState: 'active',
      ageAttested: true,
    })
    setBusy(false)
    if (result.error) {
      setNote(result.error)
      return
    }
    const created = result.data?.user
    if (created?.userId) {
      onCreated(created)
      onChange(created.userId)
      setCreating(false)
      setQuery('')
    }
  }
  return (
    <Stack spacing={1} data-testid={testId}>
      <TextField
        label={label}
        placeholder="Search by name, email, phone, or player ID..."
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        size="small"
      />
      {selected && (
        <Stack direction="row" spacing={1} alignItems="center">
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{selected.name || selected.userId}</Typography>
          <Chip size="small" label={badge.label} color={badge.ok ? 'success' : 'warning'} />
          <Button size="small" onClick={() => onChange('')}>Clear</Button>
        </Stack>
      )}
      {!ready && recent.some((person) => !taken.has(person.userId)) && (
        <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
          {recent.filter((person) => !taken.has(person.userId)).map((person) => (
            <Chip key={person.userId} size="small" label={person.name || person.userId} onClick={() => onChange(person.userId)} />
          ))}
        </Stack>
      )}
      {ready && (
        <Stack spacing={0.25}>
          {matches.map((person) => {
            const mark = waiverBadge(person)
            const hint = playerHint(person)
            return (
              <Button
                key={person.userId}
                size="small"
                onClick={() => { onChange(person.userId); setQuery('') }}
                sx={{ justifyContent: 'space-between', textTransform: 'none', gap: 1 }}
              >
                <Box sx={{ textAlign: 'left', minWidth: 0 }}>
                  <Typography variant="body2" noWrap>{person.name || person.userId}</Typography>
                  {hint && <Typography variant="caption" color="text.secondary" noWrap>{hint}</Typography>}
                </Box>
                <Chip size="small" label={mark.label} color={mark.ok ? 'success' : 'warning'} />
              </Button>
            )
          })}
          {matches.length === 0 && <Typography variant="caption">No enrolled player matches.</Typography>}
        </Stack>
      )}
      <Button size="small" onClick={() => setCreating((open) => !open)} sx={{ alignSelf: 'flex-start' }}>+ New Guest</Button>
      {creating && (
        <Stack spacing={1}>
          <Stack direction="row" spacing={1}>
            <TextField size="small" label="First name" value={guest.first} onChange={(event) => setGuest((current) => ({ ...current, first: event.target.value }))} />
            <TextField size="small" label="Last name" value={guest.last} onChange={(event) => setGuest((current) => ({ ...current, last: event.target.value }))} />
          </Stack>
          <TextField size="small" label="Email" value={guest.email} onChange={(event) => setGuest((current) => ({ ...current, email: event.target.value }))} />
          <TextField size="small" label="Mobile number" value={guest.phone} onChange={(event) => setGuest((current) => ({ ...current, phone: event.target.value }))} helperText="Email or mobile. A mobile number gets the prep link by text." />
          <TextField size="small" label="Date of birth" type="date" InputLabelProps={{ shrink: true }} required value={guest.dob} onChange={(event) => setGuest((current) => ({ ...current, dob: event.target.value }))} />
          {note && <Alert severity="warning">{note}</Alert>}
          <Button variant="outlined" disabled={busy} onClick={saveGuest}>Save guest</Button>
        </Stack>
      )}
      <LoadingOverlay open={busy} message="Saving the guest…" />
    </Stack>
  )
}

async function withLiveState(data, venueId, venueAdmin) {
  if (!data || !venueId) return data
  const [detail, played] = await Promise.all([
    getVenue(venueId),
    venueAdmin ? listSessions({ venueId, limit: 100 }) : Promise.resolve({ data: null }),
  ])
  const live = new Map((detail.data?.venue?.machines || []).map((machine) => [machine.instanceId, machine]))
  const sessions = (played.data?.sessions || []).filter((session) => !session.venueId || session.venueId === venueId)
  const activeBySlot = new Map()
  const activeByMachine = new Map()
  for (const session of sessions) {
    if (session.status !== 'active') continue
    if (session.reservationId) activeBySlot.set(session.reservationId, session)
    if (session.instanceId && !activeByMachine.has(session.instanceId)) activeByMachine.set(session.instanceId, session)
  }
  const nowMs = Date.now()
  return {
    ...data,
    machines: (data.machines || []).map((machine) => mergeLiveLink(machine, live.get(machine.instanceId))),
    reservations: (data.reservations || []).map((item) => {
      const linked = activeBySlot.get(item.slotId)
      const onBay = activeByMachine.get(item.resourceId)
      const session = linked || (onBay && (!onBay.reservationId || onBay.reservationId === item.slotId) ? onBay : null)
      const fresh = live.get(item.resourceId)
      const operating = fresh?.treadmillState === 'OPERATING' || fresh?.sessionActive === true || Boolean(session)
      const start = Date.parse(item.startTime || '')
      const end = Date.parse(item.endTime || '')
      const covers = start <= nowMs && end > nowMs
      if (item.sessionStatus === 'completed' || item.sessionStatus === 'ended') return item
      if (session || (operating && covers)) return { ...item, sessionStatus: 'active' }
      return item
    }),
  }
}

export default function ReservationsPage() {
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const { user } = useAuth()
  // The tenant media list needs a venue admin; Front Desk works from the venue's own library.
  const venueAdmin = cloudCapabilities(user).venueAdmin
  const [date, setDate] = useState(() => venueToday())
  const [datePicked, setDatePicked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [grid, setGrid] = useState(null)
  const [users, setUsers] = useState([])
  const [groups, setGroups] = useState([])
  const [booking, setBooking] = useState(null)
  const [detail, setDetail] = useState(null)
  const [cancelConfirm, setCancelConfirm] = useState(false)
  const [blocking, setBlocking] = useState(false)
  const [openBlock, setOpenBlock] = useState(null)
  const [playerId, setPlayerId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [mediaChoices, setMediaChoices] = useState([])
  const [busy, setBusy] = useState(false)
  const [passText, setPassText] = useState('')
  const [scan, setScan] = useState(null)
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [walkQueueOpen, setWalkQueueOpen] = useState(false)
  const [walkInPlayer, setWalkInPlayer] = useState('')
  const [walkInGroup, setWalkInGroup] = useState(false)
  const [walkInLabel, setWalkInLabel] = useState('')
  const [walkInExtras, setWalkInExtras] = useState([''])
  const [bookingWait, setBookingWait] = useState(false)
  const [waitLabel, setWaitLabel] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const scroller = useRef(null)
  const topScroller = useRef(null)
  const syncingScroll = useRef(false)
  const scrolledKey = useRef('')
  const [ghost, setGhost] = useState(null)
  const [paymentChoice, setPaymentChoice] = useState('pay_at_venue')

  const load = useCallback(async () => {
    if (!venueCtx?.ready) return
    if (!venueId) {
      setGrid(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setGrid(null)
    setError('')
    const [availability, people, playGroups, titles] = await Promise.all([
      getVenueAvailability(venueId, date),
      listUsers(),
      listPlayGroups(),
      venueAdmin ? listMedia() : listVenueMediaLibrary(venueId),
    ])
    if (availability.error) {
      setError(availability.error)
      setGrid(null)
      setLoading(false)
      return
    }
    setGrid(await withLiveState(availability.data || null, venueId, venueAdmin))
    const active = (people.data?.users || []).filter((person) => person.enrollmentState === 'active')
    setUsers(active)
    const bookable = (playGroups.data?.groups || []).filter((group) => (group.memberUserIds || []).length >= 2)
    setGroups(bookable)
    setMediaChoices(titles.data?.media || (titles.data?.titles || []).filter((title) => title.enabled))
    setLoading(false)
  }, [date, venueAdmin, venueCtx?.ready, venueId])

  useEffect(() => {
    load()
  }, [load])

  const timezone = grid?.timezone
  const today = venueToday(timezone, now)
  const isToday = date === today

  // The page opens on the browser's day; the venue's day can differ until its time zone is known.
  useEffect(() => {
    if (!datePicked && timezone && date !== today) setDate(today)
  }, [date, datePicked, timezone, today])

  const pickDate = (next) => {
    setDatePicked(true)
    setDate(next)
  }

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [])

  // Machine status changes while the desk watches today's grid.
  useEffect(() => {
    if (!venueId || !isToday) return undefined
    const timer = setInterval(async () => {
      const result = await getVenueAvailability(venueId, date)
      if (!result.error && result.data) setGrid(await withLiveState(result.data, venueId, venueAdmin))
    }, 5 * 1000)
    return () => clearInterval(timer)
  }, [date, isToday, venueAdmin, venueId])

  const bookingIncrement = Number(grid?.bookingIncrementMinutes) > 0
    ? Number(grid.bookingIncrementMinutes)
    : 30
  const ticks = useMemo(
    () => columnsFrom(grid?.open, grid?.close, 30),
    [grid?.open, grid?.close],
  )
  const machines = useMemo(
    () => (grid?.machines || []).slice().sort(compareMachineOrder),
    [grid],
  )
  const reservations = useMemo(() => grid?.reservations || [], [grid])
  const recentPlayers = useMemo(() => {
    const ranked = reservations
      .filter((item) => item.userId && (item.status === 'checked_in' || item.sessionStatus))
      .slice()
      .sort((a, b) => Date.parse(b.startTime || '') - Date.parse(a.startTime || ''))
    const found = []
    for (const item of ranked) {
      if (found.length >= 3) break
      const person = users.find((entry) => entry.userId === item.userId)
      if (person && !found.some((entry) => entry.userId === person.userId)) found.push(person)
    }
    return found
  }, [reservations, users])
  const turnover = configuredTurnoverSeconds(grid, venueCtx?.venue) / 60
  const openMs = Date.parse(grid?.open || '')
  const closeMs = Date.parse(grid?.close || '')
  const trackWidth = Number.isFinite(openMs) && Number.isFinite(closeMs) && closeMs > openMs
    ? ((closeMs - openMs) / 60000) * PX_PER_MIN
    : 0
  const gapBounds = useMemo(() => ({
    openMs, closeMs, nowMs: now, today: isToday, minMinutes: bookingIncrement,
  }), [openMs, closeMs, now, isToday, bookingIncrement])
  const gapsByMachine = useMemo(() => {
    const map = new Map()
    for (const machine of machines) map.set(machine.instanceId, openGaps(machine, reservations, turnover, gapBounds))
    return map
  }, [machines, reservations, turnover, gapBounds])
  const dayOpen = Number.isFinite(openMs)
  const dayClose = Number.isFinite(closeMs)
  const nowPx = isToday && dayOpen && dayClose && trackWidth > 0
    ? Math.min(Math.max(((now - openMs) / 60000) * PX_PER_MIN, 0), trackWidth)
    : null
  const showNowLine = nowPx != null && now >= openMs - 30 * 60 * 1000 && now <= closeMs + 30 * 60 * 1000

  const scrollToNow = useCallback(() => {
    if (nowPx == null || !scroller.current) return
    const target = Math.max(0, nowPx - 2 * COLUMN_PX)
    scroller.current.scrollLeft = target
    if (topScroller.current) topScroller.current.scrollLeft = target
  }, [nowPx])

  useLayoutEffect(() => {
    if (loading || !grid || grid.closed || !isToday || nowPx == null) return
    const key = `${date}:${openMs}`
    if (scrolledKey.current === key) return
    scrolledKey.current = key
    scrollToNow()
  }, [loading, grid, isToday, date, openMs, nowPx, scrollToNow])

  const syncScroll = (source) => (event) => {
    if (syncingScroll.current) return
    syncingScroll.current = true
    const left = event.currentTarget.scrollLeft
    if (source !== 'top' && topScroller.current) topScroller.current.scrollLeft = left
    if (source !== 'main' && scroller.current) scroller.current.scrollLeft = left
    syncingScroll.current = false
  }

  const userName = (userId) => users.find((person) => person.userId === userId)?.name || userId || 'Player'
  const userRecord = (userId) => users.find((person) => person.userId === userId) || null
  const mediaLabel = (item) => {
    if (!item) return ''
    if (item.titleName) return item.titleName
    if (item.mediaId) {
      const title = mediaChoices.find((entry) => entry.mediaId === item.mediaId || entry.id === item.mediaId)
      return title?.name || title?.title || item.mediaId
    }
    return ''
  }
  const machineName = (instanceId) => machines.find((item) => item.instanceId === instanceId)?.displayName || instanceId
  const columnOf = (iso) => Math.min(
    Math.max(Math.floor((Date.parse(iso) - openMs) / (30 * 60 * 1000)), 0),
    Math.max(ticks.length - 1, 0),
  )

  const minutesAt = (machineId, startTime) => {
    const start = Date.parse(startTime || '')
    const gap = (gapsByMachine.get(machineId) || []).find((item) => Date.parse(item.startTime) <= start && start < Date.parse(item.endTime))
      || (gapsByMachine.get(machineId) || []).find((item) => Date.parse(item.startTime) === start)
    if (!gap) return 0
    return Math.max(0, gap.bookableMinutes - Math.round((start - Date.parse(gap.startTime)) / 60000))
  }

  const openBooking = (machineId, startTime) => {
    setGroupId('')
    setMessage('')
    setPaymentChoice('pay_at_venue')
    const snapped = snapInGap(
      (gapsByMachine.get(machineId) || []).find((gap) => Date.parse(gap.startTime) <= Date.parse(startTime) && Date.parse(startTime) < Date.parse(gap.endTime)),
      Date.parse(startTime),
      5,
      bookingIncrement,
    ) || startTime
    const run = minutesAt(machineId, snapped)
    setBooking({
      machineId,
      machineIds: [machineId],
      startTime: snapped,
      minutes: Math.min(bookingIncrement, run || bookingIncrement),
    })
  }

  const bookingRun = booking ? minutesAt(booking.machineId, booking.startTime) : 0
  const bookingSeats = !booking ? [] : (booking.groupMode ? (booking.machineIds || []) : [booking.machineId])
    .filter((id, index, list) => id && list.indexOf(id) === index)
    .map((resourceId) => ({
      resourceId,
      userId: resourceId === booking.machineId ? playerId : (booking.seats?.[resourceId] || ''),
    }))
  const bookingReady = bookingSeats.length >= (booking?.groupMode ? 2 : 1)
    && bookingSeats.every((seat) => seat.userId)
    && new Set(bookingSeats.map((seat) => seat.userId)).size === bookingSeats.length

  const chooseBookingMachine = (machineId) => {
    const startTime = gapsByMachine.get(machineId)?.[0]?.startTime
    if (!startTime) return
    const run = minutesAt(machineId, startTime)
    setBooking({
      machineId,
      machineIds: [machineId],
      startTime,
      minutes: Math.min(booking.minutes, run || bookingIncrement),
      seats: {},
    })
  }

  const chooseBookingStart = (startTime) => {
    const run = minutesAt(booking.machineId, startTime)
    setBooking((current) => ({ ...current, startTime, minutes: Math.min(current.minutes, run || current.minutes) }))
  }

  const book = async () => {
    if (!booking?.startTime) return
    const startTime = booking.startTime
    const endTime = new Date(Date.parse(startTime) + booking.minutes * 60 * 1000).toISOString()
    const selectedMachines = (booking.groupMode ? (booking.machineIds || []) : [booking.machineId])
      .filter((id, index, list) => id && list.indexOf(id) === index)
    const seats = selectedMachines.map((resourceId) => ({
      resourceId,
      userId: resourceId === booking.machineId ? playerId : (booking.seats?.[resourceId] || ''),
    }))
    if (seats.some((seat) => !seat.userId)) {
      setMessage('Choose a player for each machine.')
      setReceipt({ title: 'Booking was not saved', body: 'Choose a player for each machine.' })
      return
    }
    if (new Set(seats.map((seat) => seat.userId)).size !== seats.length) {
      setMessage('Each machine needs a different player.')
      setReceipt({ title: 'Booking was not saved', body: 'Each machine needs a different player. A player already chosen for this group is left out of the other lists.' })
      return
    }
    const blocked = seats.find((seat) => minutesAt(seat.resourceId, startTime) < booking.minutes)
    if (blocked) {
      const body = `${machineName(blocked.resourceId)} does not have the turnover window free for that length.`
      setMessage(body)
      setReceipt({ title: 'Booking was not saved', body })
      return
    }
    setBusy(true)
    setBookingWait(true)
    setMessage('')
    const groupBookingId = seats.length > 1 ? `gbook-${Date.now()}` : ''
    const placed = []
    try {
      for (const seat of seats) {
        const result = await bookReservation({
          venueId,
          userId: seat.userId,
          resourceId: seat.resourceId,
          startTime,
          endTime,
          source: 'staff',
          ...(groupId ? { playGroupId: groupId, groupBookingId } : {}),
        })
        if (result.error) {
          const body = placed.length
            ? `Booked ${placed.length} of ${seats.length}. ${machineName(seat.resourceId)}: ${result.error}`
            : result.error
          setMessage(body)
          setReceipt({ title: 'Booking was not saved', body })
          return
        }
        placed.push({ seat, result })
      }
      const when = timeOfDay(startTime, timezone)
      const who = seats.map((seat) => userName(seat.userId)).join(', ')
      const where = seats.map((seat) => machineName(seat.resourceId)).join(', ')
      setBooking(null)
      setGroupId('')
      setMessage(seats.length > 1 ? `Group booked on ${seats.length} machines.` : 'Reservation booked')
      setReceipt({
        title: 'Booking confirmed',
        body: `${who} · ${where} · ${when}. ${emailSentence(placed.map((item) => item.result))}`,
        links: placed.map((item) => ({
          name: userName(item.seat.userId),
          prepUrl: item.result.data?.prepUrl || '',
          slotId: item.result.data?.reservation?.slotId || '',
        })).filter((item) => item.prepUrl),
        kioskUrl: placed.find((item) => item.result.data?.kioskUrl)?.result.data?.kioskUrl || '',
      })
    } finally {
      setBusy(false)
      setBookingWait(false)
      if (placed.length) await load()
    }
  }

  const cancel = async () => {
    if (!detail?.slotId) return
    setBusy(true)
    setWaitLabel('Cancelling…')
    const result = await cancelReservation(detail.slotId)
    setBusy(false)
    setWaitLabel('')
    if (result.error) {
      setMessage(result.error)
      setCancelConfirm(false)
      return
    }
    setCancelConfirm(false)
    setDetail(null)
    setMessage('Reservation cancelled')
    await load()
  }

  const checkIn = async () => {
    if (!detail?.slotId) return
    setBusy(true)
    setWaitLabel('Checking in…')
    const result = await checkInReservation(detail.slotId)
    setBusy(false)
    setWaitLabel('')
    if (result.error) {
      setMessage(result.error)
      return
    }
    setDetail(null)
    const ready = result.data?.readiness
    const local = deskReadiness(userRecord(detail.userId), detail)
    const readiness = ready?.badge === 'Action Needed' || ready?.eligible === false
      ? `Checked in · ${playReadinessText(ready) || `Action Needed: ${formatNotReady(ready?.failureMessage)}`}`
      : (ready?.eligible === true || ready?.badge === 'Eligible to Play'
        ? `${userName(detail.userId)} · Checked in · Eligible to Play`
        : `Checked in · ${local.label}`)
    setMessage(result.data?.group?.groupWaiting
      ? 'Checked in. The session waits until every player in the group is checked in.'
      : readiness)
    await load()
  }

  const startRun = async () => {
    const seat = detail
    setDetail(null)
    setMessage(`Asking ${machineName(seat.resourceId)} to start…`)
    const result = await startOnMachine({
      venueId,
      instanceId: seat.resourceId,
      reservationId: seat.slotId,
      mediaId: seat.mediaId,
      playerName: userName(seat.userId),
      machineName: machineName(seat.resourceId),
    })
    setMessage(result.message)
    await load()
  }

  const addTime = async (minutes) => {
    setBusy(true)
    setWaitLabel('Adding time…')
    const result = await extendReservation(detail.slotId, minutes)
    setBusy(false)
    setWaitLabel('')
    setDetail(null)
    setMessage(result.error
      ? (result.code === 'CALENDAR_CONFLICT' ? 'The machine is needed again by then. No time was added.' : result.error)
      : `${userName(detail.userId)} now has ${machineName(detail.resourceId)} until ${timeOfDay(result.data.reservation.endTime, timezone)}`)
    await load()
  }

  const endBlock = async () => {
    setBusy(true)
    setWaitLabel('Opening the machine…')
    const result = await releaseCalendarBlock(openBlock.machineId, openBlock.entryId)
    setBusy(false)
    setWaitLabel('')
    setOpenBlock(null)
    setMessage(result.error || `${machineName(openBlock.machineId)} can be booked again`)
    await load()
  }

  const checkInByPass = async (raw) => {
    const payload = String(raw ?? passText).trim()
    if (!payload) return
    setScanOpen(false)
    const payloadToSend = passPayload(payload)
    if (!isPassCode(payloadToSend)) {
      setScan({ error: 'That code is not a Bandit session pass. Ask the Player to open their pass.' })
      return
    }
    setBusy(true)
    setWaitLabel('Checking in…')
    setScan(null)
    const result = await redeemSessionPass(payloadToSend)
    setBusy(false)
    setWaitLabel('')
    if (result.error) {
      const machineId = result.data?.resourceId || result.data?.deviceId || ''
      setScan({
        error: passFailureMessage(result.code, { machineName: machineName(machineId) }),
        code: result.code || '',
        waiver: result.code === 'SESSION_PASS_EXPIRED' ? false : /waiver|guardian/i.test(result.error || ''),
      })
      return
    }
    const body = result.data || {}
    const waiverNeeded = body.waiver?.current === false || /waiver|guardian/i.test(body.failureMessage || '')
    setScan({
      name: body.player?.displayName || body.player?.userId || 'Player',
      status: body.reservation?.status || '',
      eligible: body.badge === 'Eligible to Play' || (body.badge !== 'Action Needed' && body.eligible !== false && !waiverNeeded),
      reason: body.badge === 'Action Needed' ? playReadinessText(body) : (body.failureMessage || ''),
      waiver: waiverNeeded,
      code: '',
    })
    setPassText('')
    await load()
  }

  const addWalkIn = async () => {
    const party = (walkInGroup ? [walkInPlayer, ...walkInExtras] : [walkInPlayer]).map((id) => String(id || ''))
    if (party.some((id) => !id)) {
      setReceipt({ title: 'Booking was not saved', body: 'Choose a player for each machine.' })
      return
    }
    if (new Set(party).size !== party.length) {
      setReceipt({ title: 'Booking was not saved', body: 'Each machine needs a different player.' })
      return
    }
    const plan = walkInPlan(machines, reservations, turnover, {
      openMs, closeMs, nowMs: Date.now(), today: true, minMinutes: bookingIncrement,
    }, party.length)
    if (!plan) {
      const body = party.length > 1
        ? 'Not enough machines are free at the same time for this group.'
        : machines.length && machines.every((machine) => machineHealth(machine).offline)
          ? 'Every machine is offline. A walk-in needs a machine that is connected.'
          : 'No open time is left today.'
      setMessage(body)
      setReceipt({ title: 'Booking was not saved', body })
      return
    }
    const minutes = Math.min(bookingIncrement, ...plan.machines.map((item) => item.bookableMinutes))
    let startMs = Date.parse(plan.startTime)
    if (startMs <= Date.now() + 15000) {
      const bumped = snapUpMs(Date.now() + 15000, 5)
      const shift = Math.round((bumped - startMs) / 60000)
      if (plan.machines.every((item) => item.bookableMinutes - shift >= minutes)) startMs = bumped
    }
    const startTime = new Date(startMs).toISOString()
    const endTime = new Date(startMs + minutes * 60 * 1000).toISOString()
    setBusy(true)
    setBookingWait(true)
    setMessage('')
    const groupBookingId = party.length > 1 ? `gbook-${Date.now()}` : ''
    const walkInGroupId = groups.find((item) => item.name.toLowerCase() === walkInLabel.trim().toLowerCase())?.groupId || ''
    const placed = []
    try {
      for (let index = 0; index < party.length; index += 1) {
        const bay = plan.machines[index]
        const result = await bookReservation({
          venueId,
          userId: party[index],
          resourceId: bay.machineId,
          startTime,
          endTime,
          source: 'walk_in',
          ...(walkInGroupId && party.length > 1 ? { playGroupId: walkInGroupId, groupBookingId } : {}),
        })
        if (result.error) {
          const body = placed.length
            ? `Booked ${placed.length} of ${party.length}. ${bay.machineName}: ${result.error}`
            : result.error
          setMessage(body)
          setReceipt({ title: 'Booking was not saved', body })
          return
        }
        const slotId = result.data?.reservation?.slotId
        if (slotId && result.data?.reservation?.status !== 'checked_in') {
          await checkInReservation(slotId)
        }
        placed.push(result)
      }
      const where = plan.machines.map((item) => item.machineName).join(', ')
      const when = timeOfDay(startTime, timezone)
      const readyLine = party.map((id) => deskReadiness(userRecord(id)).label).join(' ')
      setWalkInOpen(false)
      setWalkInGroup(false)
      setWalkInLabel('')
      setWalkInExtras([''])
      setWalkInPlayer('')
      setMessage(party.length > 1
        ? `Walk-in booked on ${where} at ${when}`
        : `Walk-in booked on ${plan.machines[0].machineName} at ${when}`)
      setReceipt({
        title: 'Booking confirmed',
        body: `${party.map((id) => userName(id)).join(', ')} · ${where} · ${when}. Checked in. ${readyLine}. ${emailSentence(placed)}`,
        links: placed.map((result, index) => ({
          name: userName(party[index]),
          prepUrl: result.data?.prepUrl || '',
          slotId: result.data?.reservation?.slotId || '',
        })).filter((item) => item.prepUrl),
        kioskUrl: placed.find((result) => result.data?.kioskUrl)?.data?.kioskUrl || '',
      })
    } finally {
      setBusy(false)
      setBookingWait(false)
      if (placed.length) await load()
    }
  }

  const openWalkIn = () => {
    if (!isToday) {
      pickDate(today)
      setMessage("Walk-ins go on today's grid. Choose the Player again.")
      return
    }
    setWalkInGroup(false)
    setWalkInLabel('')
    setWalkInExtras([''])
    setWalkInPlayer('')
    setWalkInOpen(true)
  }

  // New Walk-in on the Venue Dashboard opens this form, once the grid shows the venue's today. The page
  // opens on the browser's day, which can differ from the venue's until its time zone is known.
  const gridReady = Boolean(grid)
  useEffect(() => {
    if (!gridReady || !isToday) return
    try {
      if (window.sessionStorage.getItem('bandit.openWalkIn') !== '1') return
      window.sessionStorage.removeItem('bandit.openWalkIn')
    } catch {
      return
    }
    openWalkIn()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridReady, isToday])

  const canStart = (item) => {
    if (!item || item.status !== 'booked') return false
    const start = Date.parse(item.startTime)
    const end = Date.parse(item.endTime)
    const holdMs = (Number(grid?.holdMinutes) > 0 ? Number(grid.holdMinutes) : 10) * 60 * 1000
    return now >= start - holdMs && now <= end
  }

  const detailMachine = detail && machines.find((item) => item.instanceId === detail.resourceId)
  const detailMoves = detail && needsReassign(detail, detailMachine, { nowMs: now, today: isToday })
  const detailPlaying = detail ? reservationState(detail, [], { nowMs: now, machine: detailMachine }).key === 'playing' : false
  const detailLive = detail && (detail.status === 'booked' || detail.status === 'checked_in') && Date.parse(detail.endTime) > now
    && !['completed', 'ended'].includes(detail.sessionStatus)
  const moreTime = detailLive
    ? extendChoices(extendRoom(detail, detailMachine, reservations, turnover, grid?.close), grid?.bookingIncrementMinutes)
    : []
  const zone = zoneAbbreviation(timezone, date)
  const external = venueCtx?.venue?.schedulingMode === 'external'
  const externalUrl = /^https:\/\//.test(venueCtx?.venue?.externalUrl || '') ? venueCtx.venue.externalUrl : ''

  const renderReservation = (machine, item) => {
    const place = spanPx(item.startTime, item.endTime, openMs, closeMs)
    if (!place) return null
    const index = columnOf(item.startTime)
    const state = reservationState(item, [], { nowMs: now, machine })
    const payment = paymentLabel(item.payment)
    const partyId = item.playGroupId || item.groupBookingId || ''
    const groupName = (item.playGroupId && groups.find((entry) => entry.groupId === item.playGroupId)?.name) || ''
    const color = groupColor(partyId)
    if (state.key === 'no_show') {
      const shared = reservations.some((other) => other !== item && other.status !== 'no_show'
        && other.resourceId === item.resourceId && columnOf(other.startTime) === index)
      return (
        <Box
          key={item.slotId}
          data-testid={`reservation-noshow-${item.slotId}`}
          title={`No-show: ${userName(item.userId)}`}
          sx={{
            position: 'absolute', left: place.left + 2, width: place.width - 4, top: 4, bottom: 4,
            bgcolor: BLOCK_STYLE.no_show.bg, border: `1px solid ${BLOCK_STYLE.no_show.border}`,
            borderRadius: 1, px: 1, overflow: 'hidden',
            display: 'flex', alignItems: 'center',
          }}
        >
          <Typography
            variant="caption"
            noWrap
            data-testid={shared ? undefined : `slot-status-${machine.instanceId}-${index}`}
            sx={{ color: '#ffc7bd', textDecoration: 'line-through', fontWeight: 700 }}
          >
            {`No-show: ${userName(item.userId)}`}
          </Typography>
        </Box>
      )
    }
    const look = BLOCK_STYLE[state.key] || BLOCK_STYLE.reserved
    const remaining = state.key === 'playing' ? remainingLabel(item.endTime, now) : ''
    const coveredByBlock = (machine.blocks || []).some((block) => {
      const start = Date.parse(item.startTime)
      const end = Date.parse(item.endTime)
      return start < Date.parse(block.endTime) && Date.parse(block.startTime) < end
    })
    const eligibility = state.key === 'active'
      ? (item.eligibilityFailure || item.failureMessage ? `Action Needed: ${item.eligibilityFailure || item.failureMessage}` : 'Eligible to Play')
      : ''
    const moves = needsReassign(item, machine, { nowMs: now, today: isToday })
    const party = reservations.filter((other) => (
      other.slotId !== item.slotId
      && other.status !== 'no_show'
      && ((item.groupBookingId && other.groupBookingId === item.groupBookingId)
        || (item.playGroupId && other.playGroupId === item.playGroupId))
    ))
    const memberNames = [userName(item.userId), ...party.map((other) => userName(other.userId))]
    const badge = waiverBadge(userRecord(item.userId))
    const fullName = groupName || userName(item.userId)
    const lineName = String(fullName || 'Player').split(/\s+/)[0]
    const faceStart = clockFace(item.startTime, timezone)
    const faceEnd = clockFace(item.endTime, timezone)
    const when = faceStart.period && faceStart.period === faceEnd.period
      ? `${faceStart.label}–${faceEnd.label}`
      : `${faceStart.label}–${faceEnd.label} ${faceEnd.period}`.trim()
    const tip = [
      groupName,
      memberNames.join(', '),
      timeRange(item.startTime, item.endTime, timezone),
      state.label,
      eligibility,
      badge?.label,
      payment,
      item.passCode ? `Pass ${item.passCode}` : '',
      moves ? 'Reassign' : '',
    ].filter(Boolean).join('\n')
    return (
      <Box
        key={item.slotId}
        role="button"
        tabIndex={0}
        data-testid={`slot-${machine.instanceId}-${index}`}
        data-state={state.key}
        title={tip}
        onClick={() => setDetail(item)}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setDetail(item) }}
        sx={{
          position: 'absolute', left: place.left + 2, width: place.width - 4, top: 5, bottom: 5, zIndex: 5,
          bgcolor: look.bg,
          backgroundImage: coveredByBlock ? HATCH : undefined,
          border: `${moves || coveredByBlock ? 2 : 1}px solid ${moves || coveredByBlock ? DOT.offline : look.border}`,
          borderRadius: 1, px: 1, py: 0.25, overflow: 'hidden', cursor: 'pointer', color: '#f4fff6',
          opacity: state.key === 'finished' ? 0.75 : 1,
          '&:hover, &:focus-visible': { filter: 'brightness(1.15)', outline: 'none' },
        }}
      >
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0 }}>
          {color && (
            <Box
              data-testid={`reservation-group-color-${item.slotId}`}
              sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, flexShrink: 0 }}
            />
          )}
          <Typography variant="caption" noWrap title={fullName} sx={{ fontWeight: 700, lineHeight: 1.25, minWidth: 0 }}>
            {lineName}
            {' · '}
            <Box
              component="span"
              data-testid={`slot-status-${machine.instanceId}-${index}`}
              sx={{ fontWeight: 800, color: state.key === 'playing' ? '#d8ffe8' : 'inherit' }}
            >
              {state.label}
            </Box>
          </Typography>
          {moves && (
            <WarningAmberIcon
              data-testid={`reservation-reassign-${item.slotId}`}
              titleAccess="Move this Player to another machine"
              sx={{ fontSize: 15, color: '#ffb4ae', flexShrink: 0 }}
            />
          )}
        </Stack>
        <Typography variant="caption" noWrap component="div" sx={{ lineHeight: 1.25 }}>
          {when}
          {remaining ? ` · ${remaining} left` : ''}
        </Typography>
      </Box>
    )
  }

  const renderRow = (machine) => {
    const health = machineHealth(machine, now)
    const gaps = gapsByMachine.get(machine.instanceId) || []
    const offlineFrom = isToday && health.offline
      ? spanPx(new Date(Math.max(now, openMs)).toISOString(), grid.close, openMs, closeMs)
      : null
    const held = reservations.filter((item) => item.resourceId === machine.instanceId)
    const firstOpen = openMarkers(gaps, 30, bookingIncrement)[0] || ''
    return (
      <Box key={machine.instanceId} data-testid={`reservation-row-${machine.instanceId}`} sx={{ display: 'flex', height: ROW_PX, mb: 0.75 }}>
        <Box
          sx={{
            width: LABEL_PX, flexShrink: 0, position: 'sticky', left: 0, zIndex: 3,
            bgcolor: 'background.paper', backgroundImage: 'inherit', display: 'flex', alignItems: 'center', pr: 1.5,
          }}
        >
          <MachineLabel machine={machine} health={health} />
        </Box>
        <Box sx={{ position: 'relative', width: trackWidth, flexShrink: 0, bgcolor: 'rgba(255,255,255,0.04)', borderRadius: 1 }}>
          {ticks.map((column) => {
            const left = ((Date.parse(column.startTime) - openMs) / 60000) * PX_PER_MIN
            if (!(left > 0)) return null
            const hour = clockFace(column.startTime, timezone).label.endsWith(':00')
            return (
              <Box
                key={column.startTime}
                sx={{
                  position: 'absolute', top: 0, bottom: 0, left, width: '1px',
                  bgcolor: hour ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
                }}
              />
            )
          })}
          {offlineFrom && (
            <Box
              data-testid={`reservation-offline-${machine.instanceId}`}
              sx={{
                position: 'absolute', top: 5, bottom: 5, left: offlineFrom.left + 2, width: offlineFrom.width - 4,
                backgroundImage: OFFLINE_HATCH, borderRadius: 1, display: 'flex', alignItems: 'center', px: 1,
              }}
            >
              <Typography variant="caption" noWrap sx={{ color: '#ffb4ae', fontWeight: 600 }}>
                {`${health.label}: not bookable`}
              </Typography>
            </Box>
          )}
          {(machine.blocks || []).map((block) => {
            const place = spanPx(block.startTime, block.endTime, openMs, closeMs)
            if (!place) return null
            const kind = block.type === 'lockout' ? 'Locked out' : block.type === 'internal' ? 'Staff use' : 'Maintenance'
            return (
              <Box
                key={`${block.type}-${block.startTime}`}
                data-testid={`reservation-block-${machine.instanceId}-${columnOf(block.startTime)}`}
                title={block.reason || kind}
                {...(block.removable ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': `${kind} on ${machine.displayName || machine.instanceId}, ${timeRange(block.startTime, block.endTime, timezone)}`,
                  onClick: () => setOpenBlock({ ...block, kind, machineId: machine.instanceId }),
                  onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') setOpenBlock({ ...block, kind, machineId: machine.instanceId }) },
                } : {})}
                sx={{
                  cursor: block.removable ? 'pointer' : 'default',
                  position: 'absolute', top: 5, bottom: 5, left: place.left + 2, width: place.width - 4,
                  bgcolor: BLOCK_STYLE.maintenance.bg,
                  backgroundImage: HATCH,
                  border: `1px solid ${BLOCK_STYLE.maintenance.border}`,
                  borderRadius: 1, px: 1, py: 0.25, overflow: 'hidden',
                }}
              >
                <Typography variant="caption" noWrap component="div" sx={{ fontWeight: 700, lineHeight: 1.35 }}>
                  {timeRange(block.startTime, block.endTime, timezone)}
                </Typography>
                <Typography variant="caption" noWrap component="div" sx={{ lineHeight: 1.35 }}>
                  {[kind, block.reason].filter(Boolean).join(' • ')}
                </Typography>
              </Box>
            )
          })}
          {turnoverBuffers(machine.instanceId, reservations, turnover, grid.close).map((buffer) => {
            const place = spanPx(buffer.startTime, buffer.endTime, openMs, closeMs)
            if (!place) return null
            return (
              <Box
                key={buffer.startTime}
                data-testid={`reservation-buffer-${machine.instanceId}-${columnOf(buffer.startTime)}`}
                data-buffer="turnover"
                title={`${buffer.minutes} min buffer · turnover window`}
                sx={{
                  position: 'absolute', top: 5, bottom: 5, left: place.left, width: place.width, zIndex: 4,
                  pointerEvents: 'none',
                  bgcolor: 'rgba(90, 98, 110, 0.72)',
                  backgroundImage: HATCH,
                  borderRadius: 0.5,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                }}
              >
                <Typography variant="caption" noWrap sx={{ color: '#e7edf5', fontSize: 9, fontWeight: 800, lineHeight: 1 }}>
                  {`${buffer.minutes}m`}
                </Typography>
              </Box>
            )
          })}
          {held.filter((item) => item.status === 'no_show').map((item) => renderReservation(machine, item))}
          {gaps.map((gap) => {
            const place = spanPx(gap.startTime, gap.endTime, openMs, closeMs)
            const freed = gap.trackStart && gap.trackStart !== gap.startTime
              ? spanPx(gap.trackStart, gap.startTime, openMs, closeMs)
              : null
            if (!place && !freed) return null
            const markers = openMarkers([gap], 30, bookingIncrement, OPEN_SPACING_MINUTES)
            const hover = ghost?.machineId === machine.instanceId
              && Date.parse(ghost.startTime) >= Date.parse(gap.startTime)
              && Date.parse(ghost.startTime) < Date.parse(gap.endTime)
            const ghostLeft = hover
              ? ((Date.parse(ghost.startTime) - openMs) / 60000) * PX_PER_MIN
              : 0
            return (
              <Box key={gap.startTime}>
                {freed && (
                  <Box
                    title="Open after the turnover window. Booking starts at the next time that has not passed."
                    sx={{
                      position: 'absolute', top: 5, bottom: 5, left: freed.left, width: freed.width, zIndex: 1,
                      bgcolor: 'rgba(46,125,79,0.08)', pointerEvents: 'none',
                    }}
                  />
                )}
                {place && (
                <>
                <Box
                  data-testid={`reservation-track-${machine.instanceId}`}
                  onMouseMove={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect()
                    const ms = Date.parse(gap.startTime) + ((event.clientX - rect.left) / PX_PER_MIN) * 60000
                    const startTime = snapInGap(gap, ms, 5, bookingIncrement)
                    setGhost((current) => (
                      current?.machineId === machine.instanceId && current?.startTime === startTime
                        ? current
                        : (startTime ? { machineId: machine.instanceId, startTime } : null)
                    ))
                  }}
                  onMouseLeave={() => setGhost((current) => (current?.machineId === machine.instanceId ? null : current))}
                  onClick={() => {
                    if (ghost?.machineId === machine.instanceId && ghost.startTime) openBooking(machine.instanceId, ghost.startTime)
                  }}
                  sx={{
                    position: 'absolute', top: 0, bottom: 0, left: place.left, width: place.width, zIndex: 2, cursor: 'pointer',
                  }}
                />
                {hover && (
                  <Box
                    sx={{
                      position: 'absolute', top: 8, height: 22, left: ghostLeft, zIndex: 6, pointerEvents: 'none',
                      px: 0.75, borderRadius: 1, bgcolor: 'rgba(155, 231, 164, 0.95)', color: '#102416',
                      fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center',
                    }}
                  >
                    {timeOfDay(ghost.startTime, timezone)}
                  </Box>
                )}
                {markers.map((startTime, index) => {
                  const left = ((Date.parse(startTime) - openMs) / 60000) * PX_PER_MIN
                  return (
                    <Button
                      key={startTime}
                      variant="outlined"
                      size="small"
                      data-testid={startTime === firstOpen ? `reservation-open-${machine.instanceId}` : `reservation-open-${machine.instanceId}-${index}`}
                      aria-label={`Open, ${machine.displayName || machine.instanceId} at ${timeOfDay(startTime, timezone)}`}
                      onClick={(event) => { event.stopPropagation(); openBooking(machine.instanceId, startTime) }}
                      startIcon={<AddIcon sx={{ fontSize: '14px !important' }} />}
                      sx={{
                        position: 'absolute', top: 18, height: 28, left: left + 2, width: OPEN_PX,
                        minWidth: 0, zIndex: 3,
                        px: 0.5, fontSize: 11, textTransform: 'none', color: '#9be7a4',
                        borderColor: 'rgba(102,187,106,0.35)', bgcolor: 'rgba(46,125,79,0.16)',
                        '& .MuiButton-startIcon': { mr: 0.25 },
                        '&:hover': { borderColor: '#66bb6a', bgcolor: 'rgba(46,125,79,0.30)' },
                      }}
                    >
                      Open
                    </Button>
                  )
                })}
                </>
                )}
              </Box>
            )
          })}
          {held.filter((item) => item.status !== 'no_show').map((item) => renderReservation(machine, item))}
        </Box>
      </Box>
    )
  }

  return (
    <PageScaffold title="Reservations">
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {external && (
        <Alert
          severity="info"
          sx={{ mb: 2 }}
          data-testid="reservations-external"
          action={externalUrl ? (
            <Button color="inherit" size="small" href={externalUrl} target="_blank" rel="noopener noreferrer">Open booking system</Button>
          ) : undefined}
        >
          Another system makes the bookings for this venue. They are shown here. Change or cancel them there.
        </Alert>
      )}
      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems={{ xs: 'flex-start', lg: 'flex-start' }} justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Box sx={{ flexShrink: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <DarkDateField
              label="Date"
              testId="reservation-date"
              value={date}
              onChange={(event) => { if (event.target.value) pickDate(event.target.value) }}
            />
            <Button variant="outlined" size="small" data-testid="reservation-today" disabled={isToday} onClick={() => pickDate(today)}>
              Today
            </Button>
            <Button variant="outlined" size="small" data-testid="reservation-previous" startIcon={<ChevronLeftIcon />} onClick={() => pickDate(addDays(date, -1))}>
              Previous
            </Button>
            <Button variant="outlined" size="small" data-testid="reservation-next" endIcon={<ChevronRightIcon />} onClick={() => pickDate(addDays(date, 1))}>
              Next
            </Button>
          </Stack>
          {timezone && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }} data-testid="reservation-timezone">
              {`Venue time (${timezone})${zone ? ` [${zone}]` : ''} · ${bufferCaption(grid, venueCtx?.venue)}`}
            </Typography>
          )}
        </Box>
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
          <Button
            variant="contained"
            color="primary"
            size="large"
            data-testid="walk-in-open"
            disabled={!venueId || busy}
            onClick={openWalkIn}
            startIcon={<AddIcon />}
            sx={{ fontWeight: 700, px: 2.5 }}
          >
            New Walk-in
          </Button>
          <Button
            variant="outlined"
            size="large"
            data-testid="walk-in-queue"
            disabled={!venueId || busy}
            onClick={() => setWalkQueueOpen(true)}
            sx={{ fontWeight: 700, px: 2 }}
          >
            {`Walk-In Queue (${waitingWalkIns(reservations, now).length} Waiting)`}
          </Button>
          <Button
            variant="outlined"
            size="large"
            data-testid="block-machine"
            disabled={!grid || Boolean(grid.closed) || !machines.length || busy}
            onClick={() => setBlocking(true)}
            sx={{ fontWeight: 700, px: 2 }}
          >
            Block a Machine
          </Button>
          <Legend />
        </Stack>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mb: 1.5 }} alignItems="center" flexWrap="wrap" useFlexGap data-testid="check-in-panel">
        <TextField
          size="small"
          placeholder="Scan / Enter Pass Code"
          value={passText}
          onChange={(event) => setPassText(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && isPassCode(passText)) checkInByPass() }}
          sx={{ width: 340 }}
          inputProps={{ 'data-testid': 'check-in-code', autoComplete: 'off', 'aria-label': 'Pass code' }}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  edge="end"
                  size="small"
                  aria-label="Scan pass with the camera"
                  data-testid="check-in-scan"
                  disabled={busy}
                  onClick={() => setScanOpen(true)}
                  sx={{ color: 'primary.light' }}
                >
                  <QrCodeScannerIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ),
          }}
        />
        <Button variant="outlined" data-testid="check-in-submit" disabled={busy || !isPassCode(passText)} onClick={() => checkInByPass()}>
          Check In
        </Button>
        {scan?.error && (
          <Alert severity="error" sx={{ py: 0, flex: '1 1 280px' }} data-testid="check-in-result">
            {scan.error}
          </Alert>
        )}
        {scan && !scan.error && (
          <Alert severity={scan.eligible ? 'success' : 'warning'} sx={{ py: 0, flex: '1 1 280px' }} data-testid="check-in-result">
            {scan.eligible
              ? `${scan.name} · Checked in · Eligible to Play`
              : (String(scan.reason || '').startsWith('Action Needed')
                ? `${scan.name} · Checked in · ${scan.reason}`
                : `${scan.name} · Checked in · Action Needed: ${formatNotReady(scan.reason)}`)}
          </Alert>
        )}
      </Stack>
      <PassScanDialog open={scanOpen} onClose={() => setScanOpen(false)} onDetected={checkInByPass} />
      {message && <Alert severity="info" sx={{ mb: 2 }} data-testid="reservations-message">{message}</Alert>}
      <LoadingOverlay
        open={((!venueCtx?.ready || loading) && !error && !grid) || busy || bookingWait}
        message={bookingWait ? 'Booking…' : (waitLabel || (busy ? 'Working…' : 'Loading the day…'))}
      />
      {venueCtx?.ready && !loading && !venueId && !error && (
        <Typography>No venue is assigned to this login.</Typography>
      )}
      {!loading && grid?.closed && <Alert severity="info">This venue is closed ({grid.closed}).</Alert>}
      {!loading && grid && !grid.closed && (
        <Box data-testid="reservation-grid">
          {isToday && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }} data-testid="reservation-now-clock">
              {`Current venue time: ${timeOfDay(new Date(now).toISOString(), timezone) || new Date(now).toLocaleTimeString()}`}
            </Typography>
          )}
          <Box
            ref={topScroller}
            onScroll={syncScroll('top')}
            data-testid="reservation-grid-hscroll"
            sx={{
              overflowX: 'auto',
              overflowY: 'hidden',
              mb: 0.5,
              height: 14,
              borderBottom: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <Box sx={{ width: LABEL_PX + trackWidth, height: 1 }} />
          </Box>
          <Box
            ref={scroller}
            onScroll={syncScroll('main')}
            sx={{
              overflowX: 'auto',
              overflowY: 'auto',
              maxHeight: 'calc(100dvh - 340px)',
              pb: 1,
            }}
          >
            <Box sx={{ position: 'relative', width: LABEL_PX + trackWidth }}>
              <Box sx={{ display: 'flex', height: HEADER_PX, position: 'sticky', top: 0, zIndex: 4, bgcolor: 'background.paper', backgroundImage: 'inherit' }}>
                <Box
                  sx={{
                    width: LABEL_PX, flexShrink: 0, position: 'sticky', left: 0, zIndex: 5, bgcolor: 'background.paper',
                    backgroundImage: 'inherit', display: 'flex', alignItems: 'flex-end', pb: 0.75,
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Machine</Typography>
                </Box>
                <Box sx={{ position: 'relative', width: trackWidth, flexShrink: 0 }}>
                  {ticks.map((column, index) => {
                    const face = clockFace(column.startTime, timezone)
                    return (
                      <Typography
                        key={column.startTime}
                        variant="body2"
                        data-testid={`reservation-column-${index}`}
                        sx={{
                          position: 'absolute',
                          bottom: 4,
                          left: index * COLUMN_PX + 2,
                          width: COLUMN_PX - 4,
                          whiteSpace: 'nowrap',
                          color: 'text.secondary',
                          fontSize: 12,
                          lineHeight: 1.2,
                        }}
                      >
                        <Box component="span" sx={{ display: 'block', fontWeight: 600 }}>{face.label}</Box>
                        <Box component="span" sx={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: 0.4 }}>
                          {face.period || '—'}
                        </Box>
                      </Typography>
                    )
                  })}
                </Box>
              </Box>
              {machines.map(renderRow)}
              {showNowLine && (
                <Box
                  data-testid="reservation-now-line"
                  sx={{
                    position: 'absolute', top: 16, bottom: 0, left: LABEL_PX + nowPx - 1, width: 2,
                    bgcolor: NOW_COLOR, zIndex: 2, pointerEvents: 'none', boxShadow: `0 0 6px ${NOW_COLOR}`,
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{ position: 'absolute', top: -16, left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap', color: NOW_COLOR, fontWeight: 600 }}
                  >
                    {`Now ${timeOfDay(new Date(now).toISOString(), timezone)}`}
                  </Typography>
                </Box>
              )}
            </Box>
            {machines.length === 0 && <Typography sx={{ mt: 2 }}>No machines are assigned to this venue.</Typography>}
          </Box>
        </Box>
      )}

      <Drawer
        anchor="right"
        open={Boolean(booking)}
        onClose={() => setBooking(null)}
        PaperProps={{ sx: { width: { xs: '100%', sm: 440 }, display: 'flex', flexDirection: 'column' } }}
      >
        {booking && (
          <Stack data-testid="reservation-book-drawer" sx={{ height: '100%', minHeight: 0 }}>
          <Stack spacing={2} sx={{ p: 3, overflowY: 'auto', flex: 1, minHeight: 0 }}>
            <Box>
              <Typography variant="h6">Book this time</Typography>
              <Typography variant="body2" color="text.secondary" data-testid="reservation-book-summary">
                {`${machineName(booking.machineId)} at ${timeOfDay(booking.startTime, timezone)}`}
              </Typography>
            </Box>
            <TextField
              select
              label="Machine"
              value={booking.machineId}
              onChange={(event) => chooseBookingMachine(event.target.value)}
              inputProps={{ 'data-testid': 'reservation-machine' }}
            >
              {machines.filter((item) => (gapsByMachine.get(item.instanceId) || []).length > 0).map((item) => (
                <MenuItem key={item.instanceId} value={item.instanceId}>{item.displayName || item.instanceId}</MenuItem>
              ))}
            </TextField>
            <Stack direction="row" spacing={2}>
              <TextField
                select
                label="Start"
                value={booking.startTime}
                onChange={(event) => chooseBookingStart(event.target.value)}
                inputProps={{ 'data-testid': 'reservation-start-time' }}
                sx={{ flex: 1 }}
              >
                {booking.startTime && !startChoices(gapsByMachine.get(booking.machineId) || [], 5, bookingIncrement).includes(booking.startTime) && (
                  <MenuItem value={booking.startTime}>{timeOfDay(booking.startTime, timezone)}</MenuItem>
                )}
                {startChoices(gapsByMachine.get(booking.machineId) || [], 5, bookingIncrement).map((startTime) => (
                  <MenuItem key={startTime} value={startTime}>{timeOfDay(startTime, timezone)}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Length"
                value={booking.minutes}
                onChange={(event) => setBooking((current) => ({ ...current, minutes: Number(event.target.value) }))}
                inputProps={{ 'data-testid': 'reservation-length' }}
                sx={{ flex: 1 }}
              >
                {lengthChoices(bookingIncrement, Math.max(bookingRun, bookingIncrement)).map((minutes) => (
                  <MenuItem key={minutes} value={minutes}>{lengthLabel(minutes)}</MenuItem>
                ))}
              </TextField>
            </Stack>
            <Divider />
            <Stack direction="row" spacing={1}>
              <Button
                variant={!booking.groupMode ? 'contained' : 'outlined'}
                onClick={() => setBooking((current) => ({ ...current, groupMode: false, machineIds: [current.machineId] }))}
              >
                Individual (1 Machine)
              </Button>
              <Button
                variant={booking.groupMode ? 'contained' : 'outlined'}
                onClick={() => setBooking((current) => ({ ...current, groupMode: true, machineIds: current.machineIds?.length ? current.machineIds : [current.machineId] }))}
              >
                Group (2–6 Machines)
              </Button>
            </Stack>
            {booking.groupMode && (
              <Stack spacing={0.5}>
                <TextField
                  size="small"
                  label="Group name"
                  value={booking.groupLabel || ''}
                  placeholder="Alpha Group"
                  onChange={(event) => {
                    const groupLabel = event.target.value
                    const match = groups.find((item) => item.name.toLowerCase() === groupLabel.trim().toLowerCase())
                    setGroupId(match?.groupId || '')
                    setBooking((current) => ({ ...current, groupLabel }))
                  }}
                  inputProps={{ 'data-testid': 'reservation-group' }}
                />
                <Typography variant="caption" color="text.secondary">
                  Check the machines that are free for this start, including the turnover window.
                </Typography>
                {machines.filter((item) => minutesAt(item.instanceId, booking.startTime) >= booking.minutes).map((item) => {
                  const checked = (booking.machineIds || []).includes(item.instanceId)
                  return (
                    <FormControlLabel
                      key={item.instanceId}
                      control={(
                        <Checkbox
                          checked={checked}
                          onChange={(event) => setBooking((current) => {
                            const ids = new Set(current.machineIds || [])
                            if (event.target.checked) ids.add(item.instanceId)
                            else ids.delete(item.instanceId)
                            const machineIds = [...ids].slice(0, 6)
                            return { ...current, machineIds, machineId: machineIds[0] || current.machineId }
                          })}
                        />
                      )}
                      label={item.displayName || item.instanceId}
                    />
                  )
                })}
              </Stack>
            )}
            <PlayerField
              label="Player"
              users={users}
              value={playerId}
              exclude={Object.values(booking.seats || {})}
              onChange={(userId) => {
                setPlayerId(userId)
                setBooking((current) => ({
                  ...current,
                  seats: Object.fromEntries(Object.entries(current.seats || {}).filter(([, id]) => id !== userId)),
                }))
              }}
              testId="reservation-player"
              venueId={venueId}
              recent={recentPlayers}
              onCreated={(created) => setUsers((current) => [created, ...current.filter((item) => item.userId !== created.userId)])}
            />
            {booking.groupMode && (booking.machineIds || []).filter((id) => id !== booking.machineId).map((id) => (
              <PlayerField
                key={id}
                label={machineName(id)}
                users={users}
                value={booking.seats?.[id] || ''}
                exclude={[
                  playerId,
                  ...Object.entries(booking.seats || {}).filter(([seatId]) => seatId !== id).map(([, userId]) => userId),
                ]}
                onChange={(userId) => setBooking((current) => ({ ...current, seats: { ...current.seats, [id]: userId } }))}
                testId={`reservation-seat-${id}`}
                venueId={venueId}
                onCreated={(created) => setUsers((current) => [created, ...current.filter((item) => item.userId !== created.userId)])}
              />
            ))}
            <TextField
              select
              size="small"
              label="Payment"
              value={paymentChoice}
              onChange={(event) => setPaymentChoice(event.target.value)}
            >
              <MenuItem value="pay_at_venue">Pay at Venue</MenuItem>
              <MenuItem value="complimentary">Complimentary</MenuItem>
              <MenuItem value="card_on_file">Card on File</MenuItem>
            </TextField>
            <Typography variant="body2" data-testid="reservation-price">
              {(() => {
                const each = Number(venueCtx?.venue?.sessionPrice)
                const bays = Math.max(1, booking.groupMode ? (booking.machineIds || []).length : 1)
                const amount = Number.isFinite(each) ? `$${(each * bays).toFixed(2)}` : 'Venue price'
                const how = paymentChoice === 'complimentary' ? 'Complimentary' : paymentChoice === 'card_on_file' ? 'Card on File' : 'Pay at Venue'
                return `${amount} · ${how} · ${bays} machine${bays === 1 ? '' : 's'} · ${lengthLabel(booking.minutes)}`
              })()}
            </Typography>
            {message && booking && <Alert severity="info">{message}</Alert>}
          </Stack>
            <Stack
              direction="row"
              spacing={1}
              justifyContent="flex-end"
              sx={{ px: 3, py: 2, borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper', flexShrink: 0 }}
            >
              {!bookingReady && (
                <Typography variant="caption" color="text.secondary" sx={{ mr: 'auto' }}>
                  {booking.groupMode && bookingSeats.length < 2
                    ? 'Choose at least two machines.'
                    : (bookingSeats.some((seat) => !seat.userId)
                      ? 'Choose a player for each machine.'
                      : 'Each machine needs a different player.')}
                </Typography>
              )}
              <Button onClick={() => setBooking(null)}>Close</Button>
              <Button
                variant="contained"
                data-testid="reservation-book-confirm"
                disabled={busy || !bookingReady}
                onClick={book}
              >
                Book
              </Button>
            </Stack>
          </Stack>
        )}
      </Drawer>

      <Dialog open={walkQueueOpen} onClose={() => setWalkQueueOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Walk-in queue</DialogTitle>
        <DialogContent>
          <Stack spacing={1} sx={{ mt: 1 }} data-testid="walk-in-queue-list">
            {waitingWalkIns(reservations, now).length === 0 ? (
              <Typography variant="body2">No walk-ins are waiting. A freed no-show or the next open slot can take one.</Typography>
            ) : waitingWalkIns(reservations, now).map((item) => (
              <Typography key={item.slotId} variant="body2">
                {`${userName(item.userId)} · ${timeOfDay(item.startTime, timezone)}`}
              </Typography>
            ))}
            {(() => {
              const slot = nextOpenMoment(machines, reservations, turnover, {
                openMs, closeMs, nowMs: now, today: isToday, minMinutes: bookingIncrement,
              })
              return slot ? (
                <Typography variant="body2" color="text.secondary">
                  {`Next open slot: ${slot.machineName} at ${timeOfDay(slot.startTime, timezone)}`}
                </Typography>
              ) : (
                <Typography variant="body2" color="text.secondary">No open slot is left today.</Typography>
              )
            })()}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWalkQueueOpen(false)}>Close</Button>
          <Button
            variant="contained"
            data-testid="walk-in-queue-assign"
            onClick={() => { setWalkQueueOpen(false); openWalkIn() }}
          >
            Assign to next open slot
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={walkInOpen} onClose={() => setWalkInOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>New walk-in</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Stack direction="row" spacing={1}>
              <Button variant={!walkInGroup ? 'contained' : 'outlined'} onClick={() => setWalkInGroup(false)}>Individual</Button>
              <Button
                variant={walkInGroup ? 'contained' : 'outlined'}
                onClick={() => {
                  setWalkInGroup(true)
                  setWalkInExtras((current) => (current.length ? current : ['']))
                }}
              >
                Group (2–6 Machines)
              </Button>
            </Stack>
            {(() => {
              const wanted = walkInGroup ? 1 + walkInExtras.length : 1
              const plan = walkInPlan(machines, reservations, turnover, {
                openMs, closeMs, nowMs: Date.now(), today: true, minMinutes: bookingIncrement,
              }, wanted)
              return plan ? (
                <Typography variant="body2" data-testid="walk-in-assignment">
                  {`Next available: ${plan.machines.map((item) => item.machineName).join(', ')} · Starts at ${timeOfDay(plan.startTime, timezone)}`}
                </Typography>
              ) : (
                <Typography variant="body2" data-testid="walk-in-assignment">
                  {wanted > 1
                    ? 'Not enough machines are free at the same time for this group.'
                    : 'Add to Walk-In Waitlist — every machine is full for a full booking.'}
                </Typography>
              )
            })()}
            {walkInGroup && (
              <TextField
                size="small"
                label="Group name"
                value={walkInLabel}
                placeholder="Alpha Group"
                onChange={(event) => setWalkInLabel(event.target.value)}
              />
            )}
            <PlayerField
              label="Player"
              users={users}
              value={walkInPlayer}
              exclude={walkInExtras}
              onChange={(userId) => {
                setWalkInPlayer(userId)
                setWalkInExtras((current) => current.map((id) => (id === userId ? '' : id)))
              }}
              testId="walk-in-player"
              venueId={venueId}
              recent={recentPlayers}
              onCreated={(created) => setUsers((current) => [created, ...current.filter((item) => item.userId !== created.userId)])}
            />
            {walkInGroup && walkInExtras.map((userId, index) => (
              <PlayerField
                key={`walk-extra-${index}`}
                label={`Player ${index + 2}`}
                users={users}
                value={userId}
                exclude={[walkInPlayer, ...walkInExtras.filter((_, extra) => extra !== index)]}
                onChange={(next) => setWalkInExtras((current) => current.map((id, extra) => (extra === index ? next : id)))}
                testId={`walk-in-player-${index + 2}`}
                venueId={venueId}
                onCreated={(created) => setUsers((current) => [created, ...current.filter((item) => item.userId !== created.userId)])}
              />
            ))}
            {walkInGroup && walkInExtras.length < 5 && (
              <Button size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => setWalkInExtras((current) => [...current, ''])}>
                Add player
              </Button>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWalkInOpen(false)}>Close</Button>
          <Button
            variant="contained"
            data-testid="walk-in-confirm"
            disabled={busy || !(walkInGroup
              ? [walkInPlayer, ...walkInExtras].every(Boolean) && new Set([walkInPlayer, ...walkInExtras]).size === walkInExtras.length + 1
              : Boolean(walkInPlayer))}
            onClick={addWalkIn}
          >
            {walkInGroup ? 'Book group walk-in' : 'Book walk-in'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(detail)}
        onClose={() => { setCancelConfirm(false); setDetail(null) }}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Reservation</DialogTitle>
        <DialogContent data-testid="reservation-detail">
          {detail && (
            <Stack spacing={1.5} sx={{ mt: 1 }}>
              {detailMoves && (
                <Alert severity="warning" data-testid="reservation-detail-reassign">
                  {`${machineName(detail.resourceId)} cannot run this session. Cancel it and book the Player on another machine before they arrive.`}
                </Alert>
              )}
              {detail && !deskReadiness(userRecord(detail.userId), detail).eligible && (
                <Alert severity="warning" data-testid="reservation-not-ready">
                  {deskReadiness(userRecord(detail.userId), detail).label}
                </Alert>
              )}
              <Card variant="outlined" data-testid="reservation-detail-card">
                <CardContent>
                  <Stack spacing={1.25}>
                    {[
                      { label: 'Player', value: userName(detail.userId) },
                      {
                        label: 'Group',
                        value: partyLabels(detail, reservations, groups).filter((label) => label !== 'Walk-in').join(' • ')
                          || (detail.playGroupId || detail.groupId || detail.groupBookingId ? (detail.playGroupId || detail.groupId || detail.groupBookingId) : ''),
                      },
                      {
                        label: 'Player status',
                        value: [
                          reservationState(detail).label || detail.status || '',
                          userRecord(detail.userId)?.enrollmentState
                            ? `Enrollment: ${userRecord(detail.userId).enrollmentState}`
                            : '',
                        ].filter(Boolean).join(' · '),
                      },
                      { label: 'Date', value: formatVenueDate(detail.startTime, timezone) },
                      { label: 'Time', value: timeRange(detail.startTime, detail.endTime, timezone) },
                      { label: 'Machine', value: machineName(detail.resourceId) },
                      { label: 'Media', value: mediaLabel(detail) },
                      { label: 'Payment', value: paymentLabel(detail.payment) },
                      {
                        label: 'Source',
                        value: detail.source === 'walk_in' ? 'Walk-in' : (detail.source || ''),
                      },
                    ].filter((row) => row.value).map((row) => (
                      <Box key={row.label}>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textTransform: 'uppercase', letterSpacing: 0.6 }}>
                          {row.label}
                        </Typography>
                        <Typography variant="body1">{row.value}</Typography>
                      </Box>
                    ))}
                  </Stack>
                </CardContent>
              </Card>
              {detailLive && !external && (
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap data-testid="reservation-extend">
                  <Typography variant="body2">{moreTime.length ? 'Add time:' : 'No time can be added. The machine is needed next.'}</Typography>
                  {moreTime.map((minutes) => (
                    <Button key={minutes} size="small" variant="outlined" disabled={busy} onClick={() => addTime(minutes)}>{`+${minutes} min`}</Button>
                  ))}
                </Stack>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Button onClick={() => { setCancelConfirm(false); setDetail(null) }}>Close</Button>
          {detail?.slotId && (
            <Button
              variant="outlined"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                setWaitLabel('Sending to the lobby…')
                const result = await sendLobbyHandoff(venueId, { slotId: detail.slotId })
                setBusy(false)
                setWaitLabel('')
                setMessage(result.error
                  ? result.error
                  : 'Sent to the lobby tablet. The guest can also scan the prep code.')
                if (result.data?.prepUrl || result.data?.kioskUrl) {
                  setReceipt({
                    title: 'Lobby handoff',
                    body: result.data?.kioskUrl
                      ? 'The lobby tablet opens this guest. Leave this page open on the tablet, or let them scan the code.'
                      : 'Have the guest scan this code.',
                    links: result.data?.prepUrl ? [{ name: userName(detail.userId), prepUrl: result.data.prepUrl, slotId: detail.slotId }] : [],
                    kioskUrl: result.data?.kioskUrl || '',
                  })
                }
              }}
            >
              Send to Kiosk
            </Button>
          )}
          {detail && canStart(detail) && (
            <Button variant="contained" data-testid="reservation-start" disabled={busy} onClick={checkIn}>
              Check in
            </Button>
          )}
          {detail?.status === 'checked_in' && detailLive && !detailPlaying && (
            <Button variant="contained" data-testid="reservation-run" disabled={busy} onClick={startRun}>
              Start session
            </Button>
          )}
          {detail?.status !== 'no_show' && (
            <Button
              color="warning"
              data-testid="reservation-cancel"
              disabled={busy}
              onClick={() => setCancelConfirm(true)}
            >
              Cancel reservation
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog
        open={cancelConfirm && Boolean(detail)}
        onClose={() => setCancelConfirm(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Cancel reservation?</DialogTitle>
        <DialogContent data-testid="reservation-cancel-confirm">
          {detail && (
            <Typography sx={{ mt: 1 }}>
              {`Cancel ${userName(detail.userId)} on ${machineName(detail.resourceId)} at ${timeRange(detail.startTime, detail.endTime, timezone)}? This cannot be undone.`}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelConfirm(false)} data-testid="reservation-cancel-back">Keep reservation</Button>
          <Button color="warning" variant="contained" data-testid="reservation-cancel-confirm-btn" disabled={busy} onClick={cancel}>
            Confirm cancel
          </Button>
        </DialogActions>
      </Dialog>

      {blocking && (
        <MaintenanceBlockDialog
          machines={machines}
          times={[...columnsFrom(grid.open, grid.close, 15).map((step) => step.startTime), grid.close]}
          timeLabel={(time) => timeOfDay(time, timezone)}
          canConfirm={venueAdmin}
          nowMs={now}
          onClose={() => setBlocking(false)}
          onSaved={(text) => { setBlocking(false); setMessage(text); load() }}
        />
      )}

      <Dialog open={Boolean(openBlock)} onClose={() => setOpenBlock(null)} fullWidth maxWidth="xs">
        <DialogTitle>{openBlock?.kind}</DialogTitle>
        <DialogContent data-testid="block-detail">
          {openBlock && (
            <Typography sx={{ mt: 1 }}>
              {`${machineName(openBlock.machineId)}, ${timeRange(openBlock.startTime, openBlock.endTime, timezone)}${openBlock.reason ? `. ${openBlock.reason}` : ''}`}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenBlock(null)}>Close</Button>
          <Button variant="contained" disabled={busy} onClick={endBlock}>Remove block</Button>
        </DialogActions>
      </Dialog>

      {venueId && !external ? (
        <GroupSessionsPanel
          venueId={venueId}
          users={users}
          PlayerField={PlayerField}
          titleName={(id) => { const t = mediaChoices.find((title) => title.mediaId === id); return t?.name || t?.title || id }}
        />
      ) : null}

      <Dialog open={Boolean(receipt)} onClose={() => setReceipt(null)} fullWidth maxWidth="xs">
        <DialogTitle>{receipt?.title}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <Typography data-testid="reservation-book-receipt">{receipt?.body}</Typography>
            {(receipt?.links || []).map((link) => (
              <Stack key={link.prepUrl} spacing={0.5} alignItems="center">
                {link.name ? <Typography variant="body2">{link.name}</Typography> : null}
                <PrepQr url={link.prepUrl} />
              </Stack>
            ))}
            {receipt?.kioskUrl ? (
              <Typography variant="caption" color="text.secondary">
                {`Lobby tablet: ${receipt.kioskUrl}`}
              </Typography>
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="contained" onClick={() => setReceipt(null)}>OK</Button>
        </DialogActions>
      </Dialog>
    </PageScaffold>
  )
}
