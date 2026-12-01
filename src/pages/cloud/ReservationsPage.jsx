import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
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
import PageScaffold from '../../components/shared/PageScaffold'
import {
  bookReservation,
  createGroupInvitation,
  listMedia,
  cancelReservation,
  checkInReservation,
  getVenueAvailability,
  listPlayGroups,
  listUsers,
  listVenueMediaLibrary,
  redeemSessionPass,
} from '../../api/cloud'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import { useVenue } from '../../session/VenueContext'
import {
  HALF_HOUR_MS,
  addDays,
  freeRunMinutes,
  isPassCode,
  machineHealth,
  needsReassign,
  nextOpenSlot,
  openCells,
  partyLabels,
  paymentLabel,
  reservationState,
  turnoverBuffers,
  venueToday,
  zoneAbbreviation,
} from './frontDesk'
import PassScanDialog from './PassScanDialog'

const COLUMN_PX = 88
const LABEL_PX = 210
const ROW_PX = 54
const HEADER_PX = 50
const NOW_COLOR = '#26c6da'
const HATCH = 'repeating-linear-gradient(135deg, rgba(255,255,255,0.16) 0 5px, rgba(255,255,255,0.04) 5px 10px)'
const OFFLINE_HATCH = 'repeating-linear-gradient(135deg, rgba(229,83,75,0.24) 0 6px, rgba(229,83,75,0.06) 6px 12px)'
const DOT = { online: '#4caf50', warning: '#f2c94c', offline: '#e5534b' }
const BLOCK_STYLE = {
  reserved: { bg: '#5e4391', border: '#8b6cc9' },
  walkIn: { bg: '#1d6b73', border: '#3fa7b1' },
  active: { bg: '#2b6b45', border: '#4fae74' },
  playing: { bg: '#2b6b45', border: '#8be3ad' },
  finished: { bg: '#2f343b', border: '#4a515b' },
  maintenance: { bg: '#8f3b36', border: '#c4605a' },
}
const LENGTH_LABEL = { 30: '30 min', 60: '1 hr', 90: '1.5 hrs', 120: '2 hrs' }
const LEGEND = [
  { label: 'Open', swatch: { bgcolor: '#2e5e3e' } },
  { label: 'Reserved', swatch: { bgcolor: BLOCK_STYLE.reserved.bg } },
  { label: 'Active (Checked In)', swatch: { bgcolor: '#4fae74' } },
  { label: 'Buffer/Sanitize', swatch: { backgroundImage: HATCH, bgcolor: '#3a3f45' } },
  { label: 'Machine Offline / Maintenance', swatch: { bgcolor: DOT.offline, borderRadius: '50%' } },
]

function columnsFrom(open, close) {
  const start = Date.parse(open || '')
  const end = Date.parse(close || '')
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return []
  const columns = []
  for (let cursor = start; cursor + HALF_HOUR_MS <= end; cursor += HALF_HOUR_MS) {
    columns.push({
      startTime: new Date(cursor).toISOString(),
      endTime: new Date(cursor + HALF_HOUR_MS).toISOString(),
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
  return `${face.label} ${face.period}`
}
const timeRange = (start, end, timezone) => `${clockFace(start, timezone).label} - ${clockFace(end, timezone).label}`

/** Where an interval sits on a machine's track, clipped to the opening hours. */
function spanPx(startIso, endIso, openMs, closeMs) {
  const start = Math.max(Date.parse(startIso), openMs)
  const end = Math.min(Date.parse(endIso), closeMs)
  if (!(end > start)) return null
  return { left: ((start - openMs) / HALF_HOUR_MS) * COLUMN_PX, width: ((end - start) / HALF_HOUR_MS) * COLUMN_PX }
}

function Portrait({ src, alt }) {
  if (!src) return null
  return (
    <Box
      component="img"
      src={src}
      alt={alt}
      sx={{ width: 28, height: 28, borderRadius: '50%', mr: 1, objectFit: 'cover' }}
    />
  )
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
        maxWidth: 520,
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

function MachineLabel({ machine, health }) {
  const caption = [health.label, health.note].filter(Boolean).join(' — ')
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" spacing={0.75} alignItems="center">
        <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>{machine.displayName || machine.instanceId}</Typography>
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
  const [playerId, setPlayerId] = useState('')
  const [groupId, setGroupId] = useState('')
  const [inviteIds, setInviteIds] = useState([])
  const [mediaChoices, setMediaChoices] = useState([])
  const [mediaId, setMediaId] = useState('')
  const [busy, setBusy] = useState(false)
  const [passText, setPassText] = useState('')
  const [scan, setScan] = useState(null)
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [walkInPlayer, setWalkInPlayer] = useState('')
  const [scanOpen, setScanOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const scroller = useRef(null)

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
    setGrid(availability.data || null)
    const active = (people.data?.users || []).filter((person) => person.enrollmentState === 'active')
    setUsers(active)
    setPlayerId((current) => current || active[0]?.userId || '')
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
    const tick = setInterval(() => setNow(Date.now()), 30 * 1000)
    return () => clearInterval(tick)
  }, [])

  // Machine status changes while the desk watches today's grid.
  useEffect(() => {
    if (!venueId || !isToday) return undefined
    const timer = setInterval(async () => {
      const result = await getVenueAvailability(venueId, date)
      if (!result.error && result.data) setGrid(result.data)
    }, 60 * 1000)
    return () => clearInterval(timer)
  }, [date, isToday, venueId])

  const columns = useMemo(() => columnsFrom(grid?.open, grid?.close), [grid])
  const machines = useMemo(() => grid?.machines || [], [grid])
  const reservations = useMemo(() => grid?.reservations || [], [grid])
  const turnover = Number(grid?.turnoverMinutes) || 0
  const openMs = Date.parse(grid?.open || '')
  const closeMs = Date.parse(grid?.close || '')
  const trackWidth = columns.length * COLUMN_PX
  const open = useMemo(
    () => openCells(columns, machines, reservations, turnover, { nowMs: now, today: isToday }),
    [columns, machines, reservations, turnover, now, isToday],
  )
  const nowPx = isToday && now >= openMs && now <= closeMs ? ((now - openMs) / HALF_HOUR_MS) * COLUMN_PX : null

  useEffect(() => {
    if (nowPx == null || !scroller.current) return
    scroller.current.scrollLeft = Math.max(0, nowPx - 2 * COLUMN_PX)
    // Scroll when a day loads, not on every clock tick.
  }, [grid])

  const userName = (userId) => users.find((person) => person.userId === userId)?.name || userId || 'Player'
  const machineName = (instanceId) => machines.find((item) => item.instanceId === instanceId)?.displayName || instanceId
  const columnOf = (iso) => Math.min(Math.max(Math.floor((Date.parse(iso) - openMs) / HALF_HOUR_MS), 0), Math.max(columns.length - 1, 0))

  const openBooking = (machineId, index) => {
    setGroupId('')
    setMessage('')
    setBooking({ machineId, index, minutes: 30 })
  }

  const bookingRun = booking ? freeRunMinutes(open.get(booking.machineId), booking.index) : 0

  const chooseBookingMachine = (machineId) => {
    const indexes = [...(open.get(machineId) || [])]
    const index = indexes.find((value) => value >= booking.index) ?? indexes[0]
    if (index == null) return
    const run = freeRunMinutes(open.get(machineId), index)
    setBooking({ machineId, index, minutes: Math.min(booking.minutes, run) })
  }

  const chooseBookingStart = (index) => {
    const run = freeRunMinutes(open.get(booking.machineId), index)
    setBooking((current) => ({ ...current, index, minutes: Math.min(current.minutes, run) }))
  }

  const book = async () => {
    if (!booking) return
    const startTime = columns[booking.index].startTime
    const endTime = new Date(Date.parse(startTime) + booking.minutes * 60 * 1000).toISOString()
    setBusy(true)
    setMessage('')
    let result
    if (groupId) {
      if (!inviteIds.length || !mediaId) {
        setBusy(false)
        setMessage('Choose the players to invite and a title. They accept by picking a free machine.')
        return
      }
      result = await createGroupInvitation(groupId, { userIds: inviteIds, mediaId, startTime, endTime })
    } else {
      result = await bookReservation({ userId: playerId, resourceId: booking.machineId, startTime, endTime, venueId })
    }
    setBusy(false)
    if (result.error) {
      setMessage(result.error)
      return
    }
    setBooking(null)
    setGroupId('')
    setMessage(groupId ? 'Invitations sent. Players are not booked until they accept a machine.' : 'Reservation booked')
    await load()
  }

  const cancel = async () => {
    if (!detail?.slotId) return
    setBusy(true)
    const result = await cancelReservation(detail.slotId)
    setBusy(false)
    if (result.error) {
      setMessage(result.error)
      return
    }
    setDetail(null)
    setMessage('Reservation cancelled')
    await load()
  }

  const startSession = async () => {
    if (!detail?.slotId) return
    setBusy(true)
    const result = await checkInReservation(detail.slotId)
    setBusy(false)
    if (result.error) {
      setMessage(result.error)
      return
    }
    setDetail(null)
    setMessage(result.data?.group?.groupWaiting
      ? 'Checked in. The session waits until every player in the group is checked in.'
      : 'Session started')
    await load()
  }

  const checkInByPass = async (raw) => {
    const payload = String(raw ?? passText).trim()
    if (!payload) return
    setScanOpen(false)
    if (!isPassCode(payload)) {
      setScan({ error: 'That code is not a Bandit session pass. Ask the Player to open their pass.' })
      return
    }
    setBusy(true)
    setScan(null)
    const result = await redeemSessionPass(payload)
    setBusy(false)
    if (result.error) {
      setScan({ error: result.error })
      return
    }
    const body = result.data || {}
    setScan({
      name: body.player?.displayName || body.player?.userId || 'Player',
      status: body.reservation?.status || '',
      eligible: body.eligible !== false,
      reason: body.failureMessage || '',
    })
    setPassText('')
    await load()
  }

  const addWalkIn = async () => {
    if (!walkInPlayer) return
    const slot = nextOpenSlot(columns, machines, reservations, Date.now(), { turnoverMinutes: turnover, today: true })
    if (!slot) {
      setWalkInOpen(false)
      setMessage('No open time is left today.')
      return
    }
    setBusy(true)
    setMessage('')
    const result = await bookReservation({
      userId: walkInPlayer,
      resourceId: slot.machineId,
      startTime: slot.startTime,
      endTime: slot.endTime,
      venueId,
    })
    setBusy(false)
    setWalkInOpen(false)
    if (result.error) {
      setMessage(result.error)
      return
    }
    setMessage(`Walk-in booked on ${slot.machineName} at ${timeOfDay(slot.startTime, timezone)}`)
    await load()
  }

  const openWalkIn = () => {
    if (!isToday) {
      pickDate(today)
      setMessage("Walk-ins go on today's grid. Choose the Player again.")
      return
    }
    setWalkInPlayer((current) => current || users[0]?.userId || '')
    setWalkInOpen(true)
  }

  const canStart = (item) => {
    if (!item || item.status !== 'booked') return false
    const start = Date.parse(item.startTime)
    const end = Date.parse(item.endTime)
    const holdMs = (Number(grid?.holdMinutes) > 0 ? Number(grid.holdMinutes) : 10) * 60 * 1000
    return now >= start - holdMs && now <= end
  }

  const detailMachine = detail && machines.find((item) => item.instanceId === detail.resourceId)
  const detailMoves = detail && needsReassign(detail, detailMachine, { nowMs: now, today: isToday })
  const zone = zoneAbbreviation(timezone, date)

  const renderReservation = (machine, item) => {
    const place = spanPx(item.startTime, item.endTime, openMs, closeMs)
    if (!place) return null
    const index = columnOf(item.startTime)
    const state = reservationState(item)
    const parts = [userName(item.userId), ...partyLabels(item, reservations, groups)]
    const payment = paymentLabel(item.payment)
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
            border: '1px dashed rgba(255,255,255,0.35)', borderRadius: 1, px: 1, overflow: 'hidden',
            display: 'flex', alignItems: 'flex-end', pb: 0.25,
          }}
        >
          <Typography
            variant="caption"
            noWrap
            data-testid={shared ? undefined : `slot-status-${machine.instanceId}-${index}`}
            sx={{ opacity: 0.7 }}
          >
            {`No-show: ${userName(item.userId)}`}
          </Typography>
        </Box>
      )
    }
    const look = state.key === 'reserved' && item.source === 'walk_in'
      ? BLOCK_STYLE.walkIn
      : BLOCK_STYLE[state.key] || BLOCK_STYLE.reserved
    const moves = needsReassign(item, machine, { nowMs: now, today: isToday })
    return (
      <Box
        key={item.slotId}
        role="button"
        tabIndex={0}
        data-testid={`slot-${machine.instanceId}-${index}`}
        data-state={state.key}
        title={[timeRange(item.startTime, item.endTime, timezone), ...parts, state.label, payment, moves && 'Reassign'].filter(Boolean).join(' • ')}
        onClick={() => setDetail(item)}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setDetail(item) }}
        sx={{
          position: 'absolute', left: place.left + 2, width: place.width - 4, top: 5, bottom: 5, zIndex: 1,
          bgcolor: look.bg, border: `${moves ? 2 : 1}px solid ${moves ? DOT.offline : look.border}`,
          borderRadius: 1, px: 1, py: 0.25, overflow: 'hidden', cursor: 'pointer', color: '#f4fff6',
          opacity: state.key === 'finished' ? 0.75 : 1,
          '&:hover, &:focus-visible': { filter: 'brightness(1.15)', outline: 'none' },
        }}
      >
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0 }}>
          <Typography variant="caption" noWrap sx={{ fontWeight: 700, lineHeight: 1.35 }}>
            {timeRange(item.startTime, item.endTime, timezone)}
          </Typography>
          {moves && (
            <WarningAmberIcon
              data-testid={`reservation-reassign-${item.slotId}`}
              titleAccess="Move this Player to another machine"
              sx={{ fontSize: 15, color: '#ffb4ae', flexShrink: 0 }}
            />
          )}
        </Stack>
        <Typography variant="caption" noWrap component="div" sx={{ lineHeight: 1.35 }}>
          {parts.join(' • ')}
          {state.label && ' • '}
          <span data-testid={`slot-status-${machine.instanceId}-${index}`}>{state.label}</span>
          {payment && ` • ${payment}`}
        </Typography>
      </Box>
    )
  }

  const renderRow = (machine) => {
    const health = machineHealth(machine, now)
    const openHere = open.get(machine.instanceId) || new Set()
    const offlineFrom = isToday && health.offline ? spanPx(new Date(Math.max(now, openMs)).toISOString(), grid.close, openMs, closeMs) : null
    const held = reservations.filter((item) => item.resourceId === machine.instanceId)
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
          {columns.map((column, index) => index > 0 && (
            <Box
              key={column.startTime}
              sx={{
                position: 'absolute', top: 0, bottom: 0, left: index * COLUMN_PX, width: '1px',
                bgcolor: clockFace(column.startTime, timezone).label.endsWith(':00') ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)',
              }}
            />
          ))}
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
                sx={{
                  position: 'absolute', top: 5, bottom: 5, left: place.left + 2, width: place.width - 4,
                  bgcolor: BLOCK_STYLE.maintenance.bg, border: `1px solid ${BLOCK_STYLE.maintenance.border}`,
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
                title={`${buffer.minutes} min buffer to sanitize and check the machine`}
                sx={{
                  position: 'absolute', top: 5, bottom: 5, left: place.left, width: place.width,
                  backgroundImage: HATCH, borderRadius: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                }}
              >
                {place.width >= 24 && (
                  <Typography variant="caption" noWrap sx={{ color: 'rgba(255,255,255,0.8)', fontSize: place.width >= 90 ? undefined : 10 }}>
                    {place.width >= 90 ? `${buffer.minutes} min buffer` : `${buffer.minutes}m`}
                  </Typography>
                )}
              </Box>
            )
          })}
          {held.filter((item) => item.status === 'no_show').map((item) => renderReservation(machine, item))}
          {columns.map((column, index) => openHere.has(index) && (
            <Button
              key={column.startTime}
              variant="outlined"
              size="small"
              data-testid={`slot-${machine.instanceId}-${index}`}
              aria-label={`Open, ${machine.displayName || machine.instanceId} at ${timeOfDay(column.startTime, timezone)}`}
              onClick={() => openBooking(machine.instanceId, index)}
              startIcon={<AddIcon sx={{ fontSize: '14px !important' }} />}
              sx={{
                position: 'absolute', top: 7, bottom: 7, left: index * COLUMN_PX + 3, width: COLUMN_PX - 6, minWidth: 0,
                px: 0.5, fontSize: 12, textTransform: 'none', color: '#9be7a4',
                borderColor: 'rgba(102,187,106,0.35)', bgcolor: 'rgba(46,125,79,0.10)',
                '& .MuiButton-startIcon': { mr: 0.25 },
                '&:hover': { borderColor: '#66bb6a', bgcolor: 'rgba(46,125,79,0.30)' },
              }}
            >
              Open
            </Button>
          ))}
          {held.filter((item) => item.status !== 'no_show').map((item) => renderReservation(machine, item))}
        </Box>
      </Box>
    )
  }

  return (
    <PageScaffold title="Reservations">
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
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
              {`Venue time (${timezone})${zone ? ` [${zone}]` : ''}`}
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
          <Legend />
        </Stack>
      </Stack>
      <Stack direction="row" spacing={1} sx={{ mb: 1.5 }} alignItems="center" data-testid="check-in-panel">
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
      </Stack>
      <PassScanDialog open={scanOpen} onClose={() => setScanOpen(false)} onDetected={checkInByPass} />
      {message && <Alert severity="info" sx={{ mb: 2 }} data-testid="reservations-message">{message}</Alert>}
      {scan?.error && <Alert severity="error" sx={{ mb: 2 }} data-testid="check-in-result">{scan.error}</Alert>}
      {scan && !scan.error && (
        <Alert severity={scan.eligible ? 'success' : 'warning'} sx={{ mb: 2 }} data-testid="check-in-result">
          {scan.name} is checked in.
          {scan.eligible
            ? ' Eligible to play. The Operator confirms before the session starts.'
            : ` Not ready to play: ${scan.reason || 'see the Player record'}`}
        </Alert>
      )}
      {(!venueCtx?.ready || loading) && !error && (
        <Typography>Loading the day…</Typography>
      )}
      {venueCtx?.ready && !loading && !venueId && !error && (
        <Typography>No venue is assigned to this login.</Typography>
      )}
      {!loading && grid?.closed && <Alert severity="info">This venue is closed ({grid.closed}).</Alert>}
      {!loading && grid && !grid.closed && (
        <Box ref={scroller} sx={{ overflowX: 'auto', pb: 1 }} data-testid="reservation-grid">
          <Box sx={{ position: 'relative', width: LABEL_PX + trackWidth }}>
            <Box sx={{ display: 'flex', height: HEADER_PX }}>
              <Box
                sx={{
                  width: LABEL_PX, flexShrink: 0, position: 'sticky', left: 0, zIndex: 3, bgcolor: 'background.paper',
                  backgroundImage: 'inherit', display: 'flex', alignItems: 'flex-end', pb: 0.75,
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Machine</Typography>
              </Box>
              <Box sx={{ position: 'relative', width: trackWidth, flexShrink: 0 }}>
                {columns.map((column, index) => {
                  const face = clockFace(column.startTime, timezone)
                  const previous = index > 0 ? clockFace(columns[index - 1].startTime, timezone).period : ''
                  return (
                    <Typography
                      key={column.startTime}
                      variant="body2"
                      data-testid={`reservation-column-${index}`}
                      sx={{ position: 'absolute', bottom: 6, left: index * COLUMN_PX + 4, whiteSpace: 'nowrap', color: 'text.secondary' }}
                    >
                      {face.label}
                      {face.period !== previous && (
                        <Box component="span" sx={{ fontSize: 10, ml: 0.25 }}>{face.period}</Box>
                      )}
                    </Typography>
                  )
                })}
              </Box>
            </Box>
            {machines.map(renderRow)}
            {nowPx != null && (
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
                  Current Time
                </Typography>
              </Box>
            )}
          </Box>
          {machines.length === 0 && <Typography sx={{ mt: 2 }}>No machines are assigned to this venue.</Typography>}
        </Box>
      )}

      <Drawer anchor="right" open={Boolean(booking)} onClose={() => setBooking(null)} PaperProps={{ sx: { width: { xs: '100%', sm: 400 } } }}>
        {booking && (
          <Stack spacing={2} sx={{ p: 3 }} data-testid="reservation-book-drawer">
            <Box>
              <Typography variant="h6">Book this time</Typography>
              <Typography variant="body2" color="text.secondary" data-testid="reservation-book-summary">
                {`${machineName(booking.machineId)} at ${timeOfDay(columns[booking.index]?.startTime, timezone)}`}
              </Typography>
            </Box>
            <TextField
              select
              label="Machine"
              value={booking.machineId}
              onChange={(event) => chooseBookingMachine(event.target.value)}
              inputProps={{ 'data-testid': 'reservation-machine' }}
            >
              {machines.filter((item) => (open.get(item.instanceId)?.size || 0) > 0).map((item) => (
                <MenuItem key={item.instanceId} value={item.instanceId}>{item.displayName || item.instanceId}</MenuItem>
              ))}
            </TextField>
            <Stack direction="row" spacing={2}>
              <TextField
                select
                label="Start"
                value={booking.index}
                onChange={(event) => chooseBookingStart(Number(event.target.value))}
                inputProps={{ 'data-testid': 'reservation-start-time' }}
                sx={{ flex: 1 }}
              >
                {[...(open.get(booking.machineId) || [])].map((index) => (
                  <MenuItem key={index} value={index}>{timeOfDay(columns[index].startTime, timezone)}</MenuItem>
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
                {[30, 60, 90, 120].filter((minutes) => minutes <= Math.max(bookingRun, 30)).map((minutes) => (
                  <MenuItem key={minutes} value={minutes}>{LENGTH_LABEL[minutes]}</MenuItem>
                ))}
              </TextField>
            </Stack>
            <Divider />
            <TextField
              select
              label="Player"
              value={playerId}
              onChange={(event) => { setPlayerId(event.target.value); setGroupId('') }}
              inputProps={{ 'data-testid': 'reservation-player' }}
              disabled={Boolean(groupId)}
            >
              {users.map((person) => (
                <MenuItem key={person.userId} value={person.userId}>
                  <Portrait src={person.avatarUrl} alt="" />
                  {person.name || person.userId}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Group"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
              inputProps={{ 'data-testid': 'reservation-group' }}
            >
              <MenuItem value="">One player</MenuItem>
              {groups.map((group) => (
                <MenuItem key={group.groupId} value={group.groupId}>
                  <Portrait src={group.logoUrl} alt="" />
                  {group.name} ({group.memberUserIds.length} players)
                </MenuItem>
              ))}
            </TextField>
            {groupId && (
              <Stack spacing={1}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="subtitle2">Invite</Typography>
                  <Button size="small" onClick={() => setInviteIds(groups.find((item) => item.groupId === groupId)?.memberUserIds || [])}>
                    Invite everyone
                  </Button>
                </Stack>
                {(groups.find((item) => item.groupId === groupId)?.memberUserIds || []).map((id) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      checked={inviteIds.includes(id)}
                      onChange={(event) => setInviteIds((current) => (
                        event.target.checked ? [...current, id] : current.filter((item) => item !== id)
                      ))}
                    />
                    {' '}{userName(id)}
                  </label>
                ))}
                <TextField select label="Title" value={mediaId} onChange={(event) => setMediaId(event.target.value)}>
                  {mediaChoices.map((item) => (
                    <MenuItem key={item.mediaId} value={item.mediaId}>{item.name || item.mediaId}</MenuItem>
                  ))}
                </TextField>
              </Stack>
            )}
            {message && booking && <Alert severity="info">{message}</Alert>}
            <Stack direction="row" spacing={1} justifyContent="flex-end">
              <Button onClick={() => setBooking(null)}>Close</Button>
              <Button variant="contained" data-testid="reservation-book-confirm" disabled={busy || (!groupId && !playerId)} onClick={book}>
                Book
              </Button>
            </Stack>
          </Stack>
        )}
      </Drawer>

      <Dialog open={walkInOpen} onClose={() => setWalkInOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>New walk-in</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2">The Player is booked for the next open half hour on any machine that is online.</Typography>
            <TextField
              select
              label="Player"
              value={walkInPlayer}
              onChange={(event) => setWalkInPlayer(event.target.value)}
              inputProps={{ 'data-testid': 'walk-in-player' }}
            >
              {users.map((person) => (
                <MenuItem key={person.userId} value={person.userId}>{person.name || person.userId}</MenuItem>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWalkInOpen(false)}>Close</Button>
          <Button variant="contained" data-testid="walk-in-confirm" disabled={busy || !walkInPlayer} onClick={addWalkIn}>
            Book walk-in
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} fullWidth maxWidth="sm">
        <DialogTitle>Reservation</DialogTitle>
        <DialogContent data-testid="reservation-detail">
          {detail && (
            <Stack spacing={1} sx={{ mt: 1 }}>
              {detailMoves && (
                <Alert severity="warning" data-testid="reservation-detail-reassign">
                  {`${machineName(detail.resourceId)} cannot run this session. Cancel it and book the Player on another machine before they arrive.`}
                </Alert>
              )}
              <Typography>{userName(detail.userId)}</Typography>
              <Typography>
                {`${machineName(detail.resourceId)}, ${timeOfDay(detail.startTime, timezone)} – ${timeOfDay(detail.endTime, timezone)}`}
              </Typography>
              <Typography>Status: {reservationState(detail).label || detail.status}</Typography>
              {partyLabels(detail, reservations, groups).length > 0 && (
                <Typography>{partyLabels(detail, reservations, groups).join(' • ')}</Typography>
              )}
              {paymentLabel(detail.payment) && <Typography>Payment: {paymentLabel(detail.payment)}</Typography>}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetail(null)}>Close</Button>
          {detail && canStart(detail) && (
            <Button variant="contained" data-testid="reservation-start" disabled={busy} onClick={startSession}>
              Start session
            </Button>
          )}
          {detail?.status !== 'no_show' && (
            <Button color="warning" data-testid="reservation-cancel" disabled={busy} onClick={cancel}>
              Cancel reservation
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </PageScaffold>
  )
}
