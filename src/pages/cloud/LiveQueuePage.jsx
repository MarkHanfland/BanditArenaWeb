import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  LinearProgress,
  Tooltip,
  Dialog,
  Drawer,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import GroupsIcon from '@mui/icons-material/Groups'
import StopIcon from '@mui/icons-material/Stop'
import LoadingOverlay from '../../components/shared/LoadingOverlay'
import PageScaffold from '../../components/shared/PageScaffold'
import SafetyStopConfirmDialog from '../../components/shared/SafetyStopConfirmDialog'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import {
  addDispatchEntry,
  callNextRider,
  dispatchMachine,
  getDispatchQueue,
  getMachineLive,
  listMedia,
  dropPartyRider,
  pauseDispatchQueue,
  reassignPartyBay,
  stopAllDispatchMachines,
  removeDispatchEntry,
  updateDispatchEntry,
} from '../../api/cloud'
import { useVenue } from '../../session/VenueContext'
import MachineViewFrame from './machine/MachineViewFrame'
import RideControlsDialog from './machine/RideControlsDialog'
import {
  assignedBayList,
  boardingClockLabel,
  compareMachines,
  fleetHero,
  fleetTileStyle,
  formatMmSs,
  formatTurnoverSeconds,
  formatUpdatedAgo,
  groupTag,
  hexToRgba,
  isBoardingEntry,
  machineCounts,
  machineDisplayName,
  partySizeLabel,
  pillInk,
  queueRowActions,
  readySubtitle,
  waitingPositionLabel,
} from './liveQueue'

const PARTY_COLOR_NAMES = ['Orange', 'Gold', 'Blue', 'Purple', 'Teal', 'Pink']

function MetricCard({ label, value, subtitle, icon, image, alert, testId }) {
  return (
    <Box
      data-testid={testId}
      sx={{
        flex: '1 1 160px',
        minWidth: 150,
        px: 2,
        py: 1.5,
        borderRadius: 1.5,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'rgba(255,255,255,0.03)',
      }}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
        {icon}
        <Typography variant="caption" color="text.secondary" sx={{ letterSpacing: 0.2 }}>
          {label}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
        <Typography
          variant={String(value || '').length > 14 ? 'h6' : 'h4'}
          sx={{ fontWeight: 700, lineHeight: 1.2, color: alert ? '#f9a825' : '#fff', wordBreak: 'break-word' }}
        >
          {value}
        </Typography>
        {image ? (
          <Box
            component="img"
            src={image}
            alt=""
            data-testid={`${testId}-banner`}
            sx={{
              display: 'block',
              width: 72,
              height: 48,
              objectFit: 'contain',
              objectPosition: 'center',
              flexShrink: 0,
              borderRadius: 0.75,
              bgcolor: 'rgba(0,0,0,0.35)',
            }}
          />
        ) : null}
      </Stack>
      {subtitle ? (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {subtitle}
        </Typography>
      ) : null}
    </Box>
  )
}

function FleetTile({ machine, cycleLengthMinutes, onView }) {
  const style = fleetTileStyle(machine.dispatchState)
  const hero = fleetHero(machine, cycleLengthMinutes)
  const state = machine.dispatchState || 'ready'
  const quiet = state === 'ready'
  const grouped = !quiet && ['loading', 'in_cycle', 'unloading'].includes(state) && machine.color
  const border = machine.unloadOverTarget ? '#ff6f00' : (grouped ? machine.color : style.border)
  const groupLabel = quiet ? '' : [machine.queueCode, machine.colorName].filter(Boolean).join(' · ')
  return (
    <Box
      component="button"
      type="button"
      onClick={() => onView(machine)}
      data-testid={`lq-machine-${machine.instanceId}`}
      aria-label={`${machineDisplayName(machine)}, ${style.label}`}
      sx={{
        width: '100%',
        minHeight: 118,
        px: 1.25,
        py: 1.1,
        borderRadius: 1.5,
        border: quiet ? '1px solid' : '2px solid',
        borderColor: border,
        bgcolor: style.bg,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        textAlign: 'left',
        cursor: 'pointer',
        color: '#fff',
        font: 'inherit',
        appearance: 'none',
      }}
    >
      <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="space-between">
        <Typography sx={{ fontWeight: 800, fontSize: 13, lineHeight: 1.25, color: quiet ? '#cbd5e1' : '#fff' }}>
          {machineDisplayName(machine)}
        </Typography>
        <Chip
          size="small"
          label={style.label}
          sx={{
            height: 22,
            fontWeight: 800,
            fontSize: 11,
            color: style.pillColor || '#fff',
            bgcolor: style.pillBg || style.border,
          }}
        />
      </Stack>
      <Box sx={{ mt: 1.25 }}>
        <LinearProgress
          variant="determinate"
          value={hero.progress ?? 0}
          aria-label={hero.primary}
          sx={{
            height: 10,
            borderRadius: 99,
            bgcolor: 'rgba(0,0,0,0.35)',
            '& .MuiLinearProgress-bar': { bgcolor: grouped ? machine.color : (quiet ? '#334155' : style.border) },
          }}
        />
        <Typography
          variant="caption"
          sx={{
            display: 'block',
            mt: 0.45,
            fontWeight: quiet ? 600 : 700,
            lineHeight: 1.2,
            color: quiet ? '#8b949e' : '#fff',
          }}
        >
          {hero.primary}{hero.caption ? ` ${hero.caption}` : ''}
        </Typography>
      </Box>
      {groupLabel ? (
        <Box
          sx={{
            mt: 1,
            alignSelf: 'flex-start',
            px: 0.75,
            py: 0.15,
            borderRadius: 99,
            border: '1px solid',
            borderColor: machine.color || 'rgba(255,255,255,0.35)',
            color: '#fff',
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          {groupLabel}
        </Box>
      ) : null}
    </Box>
  )
}

function GroupTagChip({ tag }) {
  if (!tag?.code && !tag?.label) return null
  const color = tag.color || '#90a4ae'
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        px: 1,
        py: 0.35,
        borderRadius: 99,
        bgcolor: color,
        color: pillInk(color),
        fontSize: 12,
        fontWeight: 800,
        letterSpacing: 0.2,
        lineHeight: 1.3,
      }}
    >
      {tag.label || tag.code}
    </Box>
  )
}

function QueueActionButton({ action, locked, entry, onAction }) {
  if (action.secondary) {
    return (
      <Tooltip title={action.label}>
        <span className={action.hoverOnly ? 'lq-hover-edit' : undefined}>
          <IconButton
            size="small"
            aria-label={action.label}
            disabled={locked}
            onClick={(event) => {
              event.stopPropagation()
              onAction(entry, action.id)
            }}
            data-testid={`lq-${action.id}-${entry.entryId}`}
          >
            <EditOutlinedIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    )
  }
  const button = (
    <Button
      size="small"
      variant={action.variant}
      color={action.color}
      disabled={locked}
      onClick={(event) => {
        event.stopPropagation()
        onAction(entry, action.id)
      }}
      data-testid={`lq-${action.id}-${entry.entryId}`}
      sx={action.variant === 'outlined' && entry.color
        ? { borderColor: entry.color, color: entry.color }
        : (action.primary && action.variant !== 'outlined' && !locked && entry.color
          ? { bgcolor: entry.color, color: pillInk(entry.color), '&:hover': { bgcolor: entry.color, filter: 'brightness(1.08)' } }
          : undefined)}
    >
      {action.label}
    </Button>
  )
  if (!action.reason || !locked) return button
  return (
    <Tooltip title={action.reason}>
      <span>{button}</span>
    </Tooltip>
  )
}

function QueueCard({ entry, position = 0, machines, actions, canOperate, canRun, busy, paused, onAction, onOpenBays }) {
  const tag = groupTag(entry)
  const color = entry.color || '#90a4ae'
  const boarding = isBoardingEntry(entry)
  const clock = boarding ? boardingClockLabel(entry) : null
  const call = actions.find((action) => action.id === 'call-group')
  const canCall = Boolean(call && !call.disabled)
  const front = position === 1
  return (
    <Box
      data-testid={`lq-card-${entry.entryId}`}
      onClick={boarding ? () => onOpenBays(entry) : undefined}
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'minmax(148px, 0.9fr) minmax(160px, 1.3fr) auto' },
        gap: 1.5,
        alignItems: 'center',
        px: 1.5,
        py: 1.15,
        borderRadius: 1.5,
        border: `1px solid ${color}`,
        borderLeft: `4px solid ${color}`,
        bgcolor: hexToRgba(color, 0.14),
        cursor: boarding ? 'pointer' : 'default',
        '& .lq-hover-edit': { opacity: 0 },
        '&:hover .lq-hover-edit, &:focus-within .lq-hover-edit': { opacity: 1 },
      }}
    >
      <Stack spacing={0.5} alignItems="flex-start">
        <GroupTagChip tag={tag} />
        <Typography variant="body2" sx={{ fontWeight: 700 }}>{partySizeLabel(entry)}</Typography>
      </Stack>
      <Stack spacing={0.15}>
        {boarding ? (
          <>
            <Typography variant="body2" sx={{ fontWeight: 800, color: clock.overdue ? '#ffb74d' : undefined }}>{clock.clock}</Typography>
            <Typography variant="body2">{clock.gates}</Typography>
            <Typography variant="body2" color="text.secondary">{assignedBayList(entry, machines)}</Typography>
          </>
        ) : (
          <Typography variant="body2" sx={{ fontWeight: front ? 700 : 500 }}>
            {waitingPositionLabel(entry, position, front && canCall)}
          </Typography>
        )}
      </Stack>
      <Stack direction="row" spacing={0.75} justifyContent="flex-end" alignItems="center" useFlexGap flexWrap="wrap">
        {actions.filter((action) => {
          if (boarding) return action.id !== 'call-group' && action.id !== 'edit-group'
          if (action.id === 'call-group') return front || canCall
          return true
        }).map((action) => {
          const outlinedCall = action.id === 'call-group' && !front
          const hoverOnly = action.secondary && !front && !canCall
          const allowed = action.id === 'dispatch-group' ? canRun : canOperate
          const locked = !allowed || action.disabled || busy === `${action.id}-${entry.entryId}` || (paused && action.id !== 'edit-group' && action.id !== 'skip')
          return (
            <QueueActionButton
              key={action.id}
              action={{ ...action, hoverOnly, variant: outlinedCall ? 'outlined' : action.variant }}
              locked={locked}
              entry={entry}
              onAction={onAction}
            />
          )
        })}
      </Stack>
    </Box>
  )
}

function QueueZones({ waitlist, machines, readyCount, canOperate, canRun, busy, paused, onAction, onOpenBays }) {
  const readyIds = machines.filter((machine) => machine.dispatchState === 'ready').map((machine) => machine.instanceId)
  const boarding = waitlist.filter((entry) => isBoardingEntry(entry))
  const waiting = waitlist.filter((entry) => !isBoardingEntry(entry))
  return (
    <Stack spacing={2.5} data-testid="live-queue-waitlist">
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>Boarding Now</Typography>
        <Stack spacing={1}>
          {boarding.map((entry) => (
            <QueueCard
              key={entry.entryId}
              entry={entry}
              machines={machines}
              actions={queueRowActions(entry, readyCount, readyIds)}
              canOperate={canOperate}
              canRun={canRun}
              busy={busy}
              paused={paused}
              onAction={onAction}
              onOpenBays={onOpenBays}
            />
          ))}
          {!boarding.length ? (
            <Typography color="text.secondary" variant="body2">No party is boarding.</Typography>
          ) : null}
        </Stack>
      </Box>
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>Waiting Line</Typography>
        <Stack spacing={1}>
          {waiting.map((entry, index) => {
            const actions = queueRowActions(entry, readyCount, readyIds)
            return (
              <QueueCard
                key={entry.entryId}
                entry={entry}
                position={index + 1}
                machines={machines}
                actions={actions}
                canOperate={canOperate}
                canRun={canRun}
                busy={busy}
                paused={paused}
                onAction={onAction}
                onOpenBays={onOpenBays}
              />
            )
          })}
          {!waiting.length ? (
            <Typography color="text.secondary" variant="body2">Queue is empty.</Typography>
          ) : null}
        </Stack>
      </Box>
    </Stack>
  )
}

function queueOverlayMessage(busy) {
  if (busy === 'stop-all') return 'Stopping machines…'
  if (busy === 'add') return 'Adding the party…'
  if (String(busy).startsWith('call-')) return 'Calling the party…'
  if (String(busy).startsWith('dispatch-')) return 'Dispatching…'
  if (String(busy).startsWith('drop-')) return 'Dropping the rider…'
  if (String(busy).startsWith('reassign-')) return 'Moving the rider…'
  if (busy) return 'Updating the queue…'
  return 'Loading the venue…'
}

export default function LiveQueuePage() {
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const venue = venueCtx?.venue
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  // The queue is the Front Desk's. An Operator runs the rides: stop, release, dispatch, and end.
  const canOperate = caps.frontDesk
  const canRun = caps.runsMachines
  const readsTitles = caps.venueAdmin
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [queue, setQueue] = useState(null)
  const [busy, setBusy] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [updatedAt, setUpdatedAt] = useState(0)
  const [nowTick, setNowTick] = useState(Date.now())
  const [stopAllConfirmOpen, setStopAllConfirmOpen] = useState(false)
  const [partyOpen, setPartyOpen] = useState(false)
  const [partySize, setPartySize] = useState('1')
  const [partyColor, setPartyColor] = useState('Auto')
  const [editEntry, setEditEntry] = useState(null)
  const [editSize, setEditSize] = useState('1')
  const [editColor, setEditColor] = useState('Auto')
  const [editPins, setEditPins] = useState([])
  const [mediaName, setMediaName] = useState('')
  const [mediaImage, setMediaImage] = useState('')
  const [viewId, setViewId] = useState('')
  const [live, setLive] = useState(null)
  const [bayEntry, setBayEntry] = useState(null)

  const load = useCallback(async () => {
    if (!venueId) {
      setQueue(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    const res = await getDispatchQueue(venueId)
    setLoading(false)
    if (res.error) {
      setError(res.error?.message || res.error?.error || 'Could not load the Live Queue')
      return
    }
    setQueue(res.data?.queue || null)
    setUpdatedAt(Date.now())
  }, [venueId])

  useEffect(() => {
    load()
  }, [load, reloadKey])

  useEffect(() => {
    if (!venueId) return undefined
    const poll = window.setInterval(() => setReloadKey((k) => k + 1), 2000)
    const tick = window.setInterval(() => setNowTick(Date.now()), 1000)
    return () => {
      window.clearInterval(poll)
      window.clearInterval(tick)
    }
  }, [venueId])

  useEffect(() => {
    const mediaId = queue?.rideMediaId || venue?.rideMediaId
    if (!mediaId) {
      setMediaName('')
      setMediaImage('')
      return undefined
    }
    if (!readsTitles) {
      setMediaName('')
      setMediaImage('')
      return undefined
    }
    let cancel = false
    listMedia().then((res) => {
      if (cancel) return
      const rows = res.data?.media || res.data?.titles || []
      const match = rows.find((row) => row.mediaId === mediaId || row.id === mediaId)
      setMediaName(match?.title || match?.name || queue?.rideMediaName || mediaId)
      setMediaImage(match?.image || match?.cover || queue?.rideMediaImage || '')
    })
    return () => { cancel = true }
  }, [readsTitles, queue?.rideMediaId, queue?.rideMediaName, queue?.rideMediaImage, venue?.rideMediaId])

  useEffect(() => {
    if (!viewId || !venueId || !caps.venueAdmin) {
      setLive(null)
      return undefined
    }
    let cancelled = false
    const pull = async () => {
      const result = await getMachineLive(venueId, viewId)
      if (!cancelled && result.data) setLive(result.data)
    }
    pull()
    const timer = setInterval(pull, 2000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [viewId, venueId, caps.venueAdmin])

  async function run(actionId, fn) {
    if (!canRun) return
    setBusy(actionId)
    setNote('')
    const res = await fn()
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error?.error || 'Action failed')
      return
    }
    if (res.data?.queue) {
      setQueue(res.data.queue)
      setUpdatedAt(Date.now())
    } else {
      setReloadKey((k) => k + 1)
    }
    setNote(res.data?.message || 'Updated')
  }

  const machines = useMemo(
    () => [...(queue?.machines || [])].sort(compareMachines),
    [queue?.machines],
  )
  const waitlist = queue?.waitlist || []
  const counts = useMemo(() => machineCounts(machines), [machines])
  const readyCount = queue?.readyMachines ?? counts.ready
  const cycleMinutes = queue?.rideMediaMinutes ?? queue?.cycleLengthMinutes ?? venue?.cycleLengthMinutes ?? 8
  const turnoverOver = Number.isFinite(Number(queue?.avgTurnoverSeconds))
    && Number.isFinite(Number(queue?.turnoverTargetSeconds))
    && Number(queue.avgTurnoverSeconds) > Number(queue.turnoverTargetSeconds)

  const viewing = machines.find((machine) => machine.instanceId === viewId) || null

  if (viewId && caps.venueAdmin) {
    return (
      <MachineViewFrame
        title={viewing?.displayName || 'Machine'}
        backLabel="Live Queue"
        onBack={() => setViewId('')}
        venueId={venueId}
        instanceId={viewId}
        live={live}
        dispatchQueue={queue}
        onOpenInstance={setViewId}
        onDispatchChanged={() => setReloadKey((k) => k + 1)}
      />
    )
  }

  async function onRowAction(entry, actionId) {
    if (actionId === 'edit-group') {
      setEditEntry(entry)
      setEditSize(String(entry.partySize || 1))
      setEditColor(entry.colorName || 'Auto')
      setEditPins(Array.isArray(entry.pinnedInstanceIds) ? entry.pinnedInstanceIds : [])
      return
    }
    if (actionId === 'cancel' || actionId === 'skip') {
      await run(`skip-${entry.entryId}`, () => removeDispatchEntry(venueId, entry.entryId))
      return
    }
    if (actionId === 'call-group') {
      await run(`call-${entry.entryId}`, () => callNextRider(venueId, { entryId: entry.entryId }))
      return
    }
    if (actionId === 'drop-rider') {
      await run(`drop-${entry.entryId}`, () => dropPartyRider(venueId, entry.entryId, {
        instanceId: entry.bayInstanceId,
      }))
      return
    }
    if (actionId === 'reassign') {
      const ready = machines.find((machine) => machine.dispatchState === 'ready')
      await run(`reassign-${entry.entryId}`, () => reassignPartyBay(venueId, entry.entryId, {
        fromInstanceId: entry.bayInstanceId,
        toInstanceId: ready?.instanceId,
      }))
      return
    }
    if (actionId === 'dispatch-group') {
      await run(`dispatch-${entry.entryId}`, async () => {
        const ids = new Set(entry.assignedInstanceIds || [])
        const targets = machines.filter(
          (m) => ids.has(m.instanceId) || m.assignedEntryId === entry.entryId || m.groupDispatchId === entry.groupDispatchId,
        )
        const list = targets.filter((m) => m.dispatchState === 'loading')
        if (!list.length) return { error: { message: 'No boarding machines are assigned to this party' } }
        for (const machine of list) {
          const started = await dispatchMachine(venueId, machine.instanceId, {
            barrierInflated: true,
            areaClear: true,
            prerequisitesOk: true,
          })
          if (started.error) return started
        }
        return getDispatchQueue(venueId)
      })
    }
  }

  return (
    <PageScaffold
      title="Live Queue"
    >
      <LoadingOverlay
        open={(loading && !queue) || (Boolean(busy) && busy !== 'pause')}
        message={queueOverlayMessage(busy && busy !== 'pause' ? busy : '')}
      />
      {error ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert> : null}
      {note ? <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNote('')}>{note}</Alert> : null}

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        alignItems={{ md: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 2.5 }}
        flexWrap="wrap"
      >
        <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" useFlexGap>
          <Button
            data-testid="live-queue-add"
            variant="contained"
            startIcon={<AddIcon />}
            disabled={!canOperate || !venueId || busy === 'add' || queue?.paused}
            onClick={() => setPartyOpen(true)}
            sx={{ bgcolor: '#14b8a6', '&:hover': { bgcolor: '#0f766e' } }}
          >
            Add Party
          </Button>
          <Chip
            data-testid="live-queue-live"
            size="small"
            color={queue?.paused ? 'default' : 'success'}
            label={queue?.paused ? 'Paused' : 'Live'}
            sx={{ fontWeight: 700 }}
          />
          <Typography variant="caption" color="text.secondary" data-testid="live-queue-updated">
            {formatUpdatedAgo(updatedAt, nowTick)}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
          <FormControlLabel
            control={(
              <Switch
                data-testid="live-queue-pause"
                checked={Boolean(queue?.paused)}
                disabled={!canOperate || !venueId || busy === 'pause'}
                onChange={(e) => run('pause', () => pauseDispatchQueue(venueId, { paused: e.target.checked }))}
              />
            )}
            label="Pause Queue"
          />
          {canRun ? (
            <Button
              color="error"
              variant="contained"
              startIcon={<StopIcon />}
              disabled={!venueId || busy === 'stop-all'}
              onClick={() => setStopAllConfirmOpen(true)}
              data-testid="live-queue-stop-all"
            >
              Stop All Machines
            </Button>
          ) : null}
        </Stack>
      </Stack>

      {loading && !queue ? null : (
        <>
          <Stack direction="row" spacing={1.5} sx={{ mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
            <MetricCard
              testId="lq-stat-riders"
              label="Riders in Queue"
              value={queue?.headcount ?? 0}
              subtitle={`${queue?.partyCount ?? 0} parties · ${queue?.soloCount ?? 0} solo`}
              icon={<GroupsIcon sx={{ fontSize: 18, color: 'primary.main' }} />}
            />
            <MetricCard
              testId="lq-stat-media"
              label="Active Ride Media"
              image={mediaImage || queue?.rideMediaImage || ''}
              value={mediaName || queue?.rideMediaName || queue?.rideMediaId || '—'}
              subtitle={`Target Cycle: ${formatMmSs((cycleMinutes || 8) * 60)} · Load/Unload: ${formatTurnoverSeconds(queue?.turnoverTargetSeconds ?? 120)}`}
            />
            <MetricCard
              testId="lq-stat-ready"
              label="Ready Machines"
              value={readyCount}
              subtitle={readySubtitle(counts)}
            />
            <MetricCard
              testId="lq-stat-turnover"
              label="Avg Turnover"
              alert={turnoverOver}
              value={formatTurnoverSeconds(queue?.avgTurnoverSeconds)}
              subtitle={`Target: ${formatTurnoverSeconds(queue?.turnoverTargetSeconds ?? 120)} (Configurable)`}
            />
          </Stack>

          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, letterSpacing: 0.2 }}>
            Fleet Dispatch Strip ({machines.length} Machines)
          </Typography>
          <Box
            data-testid="live-queue-fleet"
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(196px, 1fr))',
              gap: 1.25,
              mb: 3,
              p: 1.25,
              borderRadius: 1.5,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'rgba(0,0,0,0.2)',
            }}
          >
            {machines.map((machine) => (
              <FleetTile
                key={machine.instanceId}
                machine={machine}
                cycleLengthMinutes={cycleMinutes}
                onView={(item) => setViewId(item.instanceId)}
              />
            ))}
            {!machines.length ? (
              <Typography color="text.secondary" sx={{ px: 1, py: 1 }}>No machines at this venue.</Typography>
            ) : null}
          </Box>

          <QueueZones
            waitlist={waitlist}
            machines={machines}
            readyCount={readyCount}
            canOperate={canOperate}
            canRun={canRun}
            busy={busy}
            paused={Boolean(queue?.paused)}
            onAction={onRowAction}
            onOpenBays={setBayEntry}
          />
        </>
      )}

      {caps.venueAdmin ? null : (
        <RideControlsDialog
          machine={viewing}
          venueId={venueId}
          onClose={() => setViewId('')}
          onChanged={() => setReloadKey((k) => k + 1)}
        />
      )}

      <Drawer anchor="right" open={Boolean(bayEntry)} onClose={() => setBayEntry(null)}>
        <Box sx={{ width: { xs: 320, sm: 400 }, p: 2.5 }} data-testid="live-queue-bay-sheet">
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            {bayEntry ? groupTag(bayEntry).label : 'Machines'}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Drop or move a rider whose gate did not pass. The rest of the party stays boarding.
          </Typography>
          <Stack spacing={1.25}>
            {(bayEntry?.assignedInstanceIds?.length
              ? bayEntry.assignedInstanceIds
              : (bayEntry?.assignedInstanceId ? [bayEntry.assignedInstanceId] : [])
            ).map((instanceId) => {
              const machine = machines.find((item) => item.instanceId === instanceId)
              const failed = machine?.gate?.sensedOk === false
              return (
                <Box key={instanceId} sx={{ p: 1.25, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
                  <Typography sx={{ fontWeight: 700 }}>{machineDisplayName(machine || { displayName: instanceId })}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    {failed ? 'Gate check failed' : 'Gate OK'}
                  </Typography>
                  {failed && canOperate ? (
                    <Stack direction="row" spacing={1}>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => onRowAction({ ...bayEntry, bayInstanceId: instanceId }, 'drop-rider')}
                      >
                        Drop rider
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={!machines.some((item) => item.dispatchState === 'ready')}
                        onClick={() => onRowAction({ ...bayEntry, bayInstanceId: instanceId }, 'reassign')}
                      >
                        Reassign machine
                      </Button>
                    </Stack>
                  ) : null}
                </Box>
              )
            })}
            {bayEntry && !(bayEntry.assignedInstanceIds?.length || bayEntry.assignedInstanceId) ? (
              <Typography variant="body2" color="text.secondary">No machines are assigned yet.</Typography>
            ) : null}
          </Stack>
        </Box>
      </Drawer>

      <Drawer anchor="right" open={Boolean(editEntry)} onClose={() => setEditEntry(null)}>
        <Box sx={{ width: { xs: 320, sm: 380 }, p: 2.5 }} data-testid="live-queue-edit-group">
          <Typography variant="h6" sx={{ fontWeight: 700 }}>Edit Group</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {editEntry ? `${groupTag(editEntry).label}. Change this party before calling them.` : ''}
          </Typography>
          <Stack spacing={2}>
            <TextField
              label="Party size"
              type="number"
              value={editSize}
              onChange={(event) => {
                const next = event.target.value
                setEditSize(next)
                const cap = Math.max(1, Number(next) || 1)
                setEditPins((current) => current.slice(0, cap))
              }}
              inputProps={{ min: 1, max: queue?.maxAdhocGroupSize || 6, 'data-testid': 'live-queue-edit-size' }}
              helperText={`1 to ${queue?.maxAdhocGroupSize || 6}`}
            />
            <TextField
              select
              label="Color tag"
              value={editColor}
              onChange={(event) => setEditColor(event.target.value)}
            >
              {['Auto', ...(queue?.partyColors || PARTY_COLOR_NAMES)].map((name) => (
                <MenuItem key={name} value={name}>{name}</MenuItem>
              ))}
            </TextField>
            <Box>
              <Typography variant="subtitle2">Pin machines</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                Leave none selected to auto-assign. Or pick exactly {Math.max(1, Number(editSize) || 1)} ready machines.
              </Typography>
              <Stack>
                {machines.filter((machine) => machine.dispatchState === 'ready').map((machine) => {
                  const checked = editPins.includes(machine.instanceId)
                  const sizeCap = Math.max(1, Number(editSize) || 1)
                  return (
                    <FormControlLabel
                      key={machine.instanceId}
                      control={(
                        <Checkbox
                          checked={checked}
                          onChange={() => {
                            setEditPins((current) => {
                              if (current.includes(machine.instanceId)) {
                                return current.filter((id) => id !== machine.instanceId)
                              }
                              if (current.length >= sizeCap) return current
                              return [...current, machine.instanceId]
                            })
                          }}
                        />
                      )}
                      label={machine.displayName || machine.instanceId}
                    />
                  )
                })}
                {!machines.some((machine) => machine.dispatchState === 'ready') ? (
                  <Typography variant="body2" color="text.secondary">No ready machines to pin.</Typography>
                ) : null}
              </Stack>
            </Box>
            <Button
              variant="contained"
              data-testid="live-queue-edit-save"
              onClick={() => {
                if (!editEntry) return
                const size = Math.max(1, Math.min(queue?.maxAdhocGroupSize || 6, Number(editSize) || 1))
                if (editPins.length && editPins.length !== size) {
                  setError('Pin one machine per rider, or leave assignment automatic')
                  return
                }
                const entryId = editEntry.entryId
                setEditEntry(null)
                run(`edit-${entryId}`, () => updateDispatchEntry(venueId, entryId, {
                  partySize: size,
                  colorName: editColor,
                  pinnedInstanceIds: editPins.slice(0, size),
                }))
              }}
            >
              Save
            </Button>
            <Button
              color="error"
              data-testid="live-queue-edit-remove"
              onClick={() => {
                if (!editEntry) return
                const entryId = editEntry.entryId
                setEditEntry(null)
                run(`skip-${entryId}`, () => removeDispatchEntry(venueId, entryId))
              }}
            >
              Remove from queue
            </Button>
            <Button onClick={() => setEditEntry(null)}>Cancel</Button>
          </Stack>
        </Box>
      </Drawer>
      <Dialog open={partyOpen} onClose={() => setPartyOpen(false)}>
        <DialogTitle>Add Party</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Party size"
            type="number"
            value={partySize}
            onChange={(event) => setPartySize(event.target.value)}
            inputProps={{ min: 1, max: queue?.maxAdhocGroupSize || 6, 'data-testid': 'live-queue-party-size' }}
            helperText={`1 to ${queue?.maxAdhocGroupSize || 6}. The next queue number is assigned automatically.`}
          />
          <TextField
            select
            margin="dense"
            label="Color tag"
            fullWidth
            value={partyColor}
            onChange={(event) => setPartyColor(event.target.value)}
          >
            {['Auto', ...(queue?.partyColors || PARTY_COLOR_NAMES)].map((name) => (
              <MenuItem key={name} value={name}>{name}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPartyOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            data-testid="live-queue-party-save"
            onClick={() => {
              const size = Math.max(1, Math.min(queue?.maxAdhocGroupSize || 6, Number(partySize) || 1))
              setPartyOpen(false)
              run('add', () => addDispatchEntry(venueId, {
                partySize: size,
                source: 'entrance',
                ...(partyColor !== 'Auto' ? { colorName: partyColor } : {}),
              }))
            }}
          >
            Add
          </Button>
        </DialogActions>
      </Dialog>
      <SafetyStopConfirmDialog
        open={stopAllConfirmOpen}
        scope="all"
        confirming={busy === 'stop-all'}
        onCancel={() => setStopAllConfirmOpen(false)}
        onConfirm={() => {
          setStopAllConfirmOpen(false)
          run('stop-all', () => stopAllDispatchMachines(venueId))
        }}
      />
    </PageScaffold>
  )
}
