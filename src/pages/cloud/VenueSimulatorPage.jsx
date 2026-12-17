import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormGroup,
  IconButton,
  InputLabel,
  LinearProgress,
  ListSubheader,
  MenuItem,
  Select,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import PauseIcon from '@mui/icons-material/Pause'
import StopIcon from '@mui/icons-material/Stop'
import SkipNextIcon from '@mui/icons-material/SkipNext'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import FastForwardIcon from '@mui/icons-material/FastForward'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined'
import PageScaffold from '../../components/shared/PageScaffold'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import {
  STEP_MARKS,
  appliesToMode,
  createRunLoop,
  findStartedRun,
  lastEventSec,
  requestCutOff,
  runAbandoned,
  runEnded,
  runIsMoving,
  runNotice,
  runProgress,
  runTakesCommands,
  settingSections,
  statusColor,
  statusWord,
  targetsForMode,
} from './venueSimulatorRun'
import {
  controlVenueSimulatorRun,
  deleteVenueSimulatorConfig,
  getVenueSimulatorRun,
  injectVenueSimulatorEvent,
  listVenueSimulatorConfigs,
  listVenueSimulatorRuns,
  listVenueSimulatorScenarios,
  resetVenueSimulatorRun,
  resetVenueSimulatorRunFully,
  saveVenueSimulatorConfig,
  startVenueSimulatorRun,
  stopVenueSimulatorRun,
  tickVenueSimulatorRun,
} from '../../api/cloud'

const MODE_FALLBACK = [
  { modeId: 'booking', label: 'Booking', tagline: 'Desk, bookings, check-in, sessions', watch: ['Reservations', 'Machines'], color: '#2F6FED' },
  { modeId: 'theme_park', label: 'Theme park', tagline: 'Queue, Call Next, dispatch', watch: ['Live Queue'], color: '#C45C26' },
  { modeId: 'training', label: 'Training', tagline: 'Roster and instructor start', watch: ['Cohort Roster'], color: '#1F7A4D' },
  { modeId: 'home', label: 'Home', tagline: 'Household self-start', watch: ['Household'], color: '#6B4E9B' },
]

const INJECT_ACTIONS = [
  { action: 'mark_no_show', label: 'No-show', modes: ['booking'] },
  { action: 'cancel_reservation', label: 'Cancel booking', modes: ['booking'] },
  { action: 'seed_walk_in', label: 'Walk-in', modes: ['booking'] },
  { action: 'remote_stop', label: 'Safety stop', modes: ['booking', 'theme_park', 'training'] },
  { action: 'hold_pings', label: 'Hold pings (link down)', modes: ['booking', 'theme_park', 'training'] },
  { action: 'resume_pings', label: 'Resume pings', modes: ['booking', 'theme_park', 'training'] },
  { action: 'refresh_presence', label: 'Ping fleet' },
]

const DEFAULT_SPEEDS = [1, 5, 10, 30, 60, 120, 300]
const CLOCKS = [
  { value: 'accelerated', label: 'Accelerated' },
  { value: 'realtime', label: 'Real time' },
  { value: 'stepped', label: 'Stepped' },
]

function getByPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj)
}

function setByPath(obj, path, value) {
  const parts = path.split('.')
  const next = structuredClone(obj)
  let cur = next
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {}
    cur = cur[parts[i]]
  }
  cur[parts[parts.length - 1]] = value
  return next
}

function deepMerge(base, over) {
  if (!over || typeof over !== 'object') return base
  const out = Array.isArray(base) ? [...base] : { ...base }
  for (const [k, v] of Object.entries(over)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base?.[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      out[k] = deepMerge(base[k], v)
    } else if (v !== undefined) {
      out[k] = v
    }
  }
  return out
}

function formatSimClock(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000))
  const pad = (n) => String(n).padStart(2, '0')
  const h = Math.floor(total / 3600)
  return `${h ? `${h}:` : ''}${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`
}

function FieldHelp({ text }) {
  if (!text) return null
  return (
    <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5, lineHeight: 1.35 }}>
      {text}
    </Typography>
  )
}

function ConfigField({ field, value, onChange }) {
  if (field.type === 'boolean') {
    return (
      <Box>
        <FormControlLabel
          sx={{ alignItems: 'flex-start', ml: 0 }}
          control={(
            <Switch
              checked={Boolean(value)}
              onChange={(e) => onChange(e.target.checked)}
              inputProps={{ 'data-testid': `sim-field-${field.path}` }}
            />
          )}
          label={<Typography variant="body2" sx={{ pt: 0.75 }}>{field.label}</Typography>}
        />
        <FieldHelp text={field.help} />
      </Box>
    )
  }
  if (field.type === 'enum') {
    return (
      <FormControl size="small" fullWidth>
        <InputLabel id={`sim-${field.path}`}>{field.label}</InputLabel>
        <Select
          labelId={`sim-${field.path}`}
          label={field.label}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`sim-field-${field.path}`}
        >
          {(field.enum || []).map((opt) => (
            <MenuItem key={opt} value={opt}>{opt}</MenuItem>
          ))}
        </Select>
        <FieldHelp text={field.help} />
      </FormControl>
    )
  }
  if (field.type === 'models') {
    const fallback = (field.options || []).filter((opt) => opt.default).map((opt) => opt.value)
    const selected = new Set(Array.isArray(value) && value.length ? value : fallback)
    const ordered = (field.options || []).filter((opt) => selected.has(opt.value)).map((opt) => opt.value)
    const rank = new Map((field.options || []).map((opt, index) => [opt.value, index]))
    return (
      <Box>
        <Typography variant="body2">{field.label}</Typography>
        <FormGroup>
          {(field.options || []).map((opt) => (
            <FormControlLabel
              key={opt.value}
              control={(
                <Checkbox
                  size="small"
                  checked={selected.has(opt.value)}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...ordered, opt.value]
                      : ordered.filter((id) => id !== opt.value)
                    if (!next.length) return
                    next.sort((a, b) => (rank.get(a) ?? 0) - (rank.get(b) ?? 0))
                    onChange(next)
                  }}
                  inputProps={{ 'data-testid': `sim-model-${opt.value}` }}
                />
              )}
              label={<Typography variant="body2">{opt.label}</Typography>}
            />
          ))}
        </FormGroup>
        <FieldHelp text={field.help} />
      </Box>
    )
  }
  return (
    <TextField
      size="small"
      fullWidth
      type={field.type === 'integer' ? 'number' : 'text'}
      label={field.label}
      helperText={field.help || undefined}
      FormHelperTextProps={{ sx: { mx: 0, mt: 0.5, lineHeight: 1.35 } }}
      value={value ?? ''}
      onChange={(e) => {
        const raw = e.target.value
        if (field.type === 'integer') onChange(raw === '' ? '' : Number(raw))
        else onChange(raw)
      }}
      inputProps={{ 'data-testid': `sim-field-${field.path}`, min: field.min, max: field.max }}
    />
  )
}

function ModeCard({ mode, selected, onSelect }) {
  return (
    <Box
      component="button"
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(mode.modeId)}
      data-testid={`sim-mode-${mode.modeId}`}
      sx={{
        textAlign: 'left',
        color: 'text.primary',
        font: 'inherit',
        cursor: 'pointer',
        border: '1px solid',
        borderColor: selected ? mode.color : 'divider',
        background: selected
          ? `linear-gradient(145deg, ${mode.color}22 0%, transparent 55%), rgba(255,255,255,0.03)`
          : 'rgba(255,255,255,0.02)',
        borderRadius: 2,
        p: 1.75,
        minHeight: 88,
        transition: 'transform 180ms ease, border-color 180ms ease, background 180ms ease',
        transform: selected ? 'translateY(-2px)' : 'none',
        boxShadow: selected ? `0 10px 28px ${mode.color}33` : 'none',
        '&:hover': {
          borderColor: mode.color,
          transform: 'translateY(-2px)',
        },
      }}
    >
      <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.2, mb: 0.5 }}>
        {mode.label}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {mode.tagline}
      </Typography>
    </Box>
  )
}

function Timeline({ script, simElapsedMs, accent }) {
  const events = script?.events || []
  const maxSec = Math.max(1, ...events.map((e) => Number(e.atSec) || 0), Math.ceil((simElapsedMs || 0) / 1000))
  const progress = Math.min(100, ((simElapsedMs || 0) / 1000 / maxSec) * 100)
  return (
    <Box data-testid="sim-timeline">
      <Box sx={{ position: 'relative', height: 10, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.06)', overflow: 'hidden', mb: 1.5 }}>
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            width: `${progress}%`,
            bgcolor: accent,
            transition: 'width 240ms linear',
          }}
        />
      </Box>
      <Stack spacing={0.75} sx={{ maxHeight: 280, overflow: 'auto', pr: 0.5 }}>
        {events.map((evt) => {
          const due = (evt.atSec * 1000) <= (simElapsedMs || 0)
          const tone = evt.status === 'done' ? 'success' : evt.status === 'failed' ? 'error' : evt.status === 'pending' && due ? 'warning' : 'default'
          return (
            <Stack
              key={evt.eventId}
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{
                py: 0.75,
                px: 1,
                borderRadius: 1,
                bgcolor: evt.status === 'pending' ? 'transparent' : 'rgba(255,255,255,0.03)',
                borderLeft: '3px solid',
                borderColor: evt.status === 'done' ? 'success.main' : evt.status === 'failed' ? 'error.main' : accent,
                opacity: evt.status === 'pending' && !due ? 0.55 : 1,
                transition: 'opacity 200ms ease, background 200ms ease',
              }}
            >
              <Typography variant="caption" sx={{ fontFamily: 'monospace', width: 56, flexShrink: 0 }}>
                {formatSimClock(evt.atSec * 1000)}
              </Typography>
              <Typography variant="body2" sx={{ flex: 1, fontWeight: 600 }}>
                {evt.label}
              </Typography>
              <Chip size="small" label={evt.status} color={tone === 'default' ? undefined : tone} variant={tone === 'default' ? 'outlined' : 'filled'} />
            </Stack>
          )
        })}
      </Stack>
    </Box>
  )
}

/** What each step of the run reported, with the failures first. */
function StepList({ run }) {
  const steps = [...(run.steps || [])].reverse().sort((a, b) => (b.status === 'fail') - (a.status === 'fail'))
  if (!steps.length) return null
  return (
    <Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 0.75 }}>Results</Typography>
      <Stack
        spacing={0.75}
        sx={{ maxHeight: 260, overflow: 'auto' }}
        data-testid="venue-simulator-steps"
        tabIndex={0}
        role="region"
        aria-label="Run results"
      >
        {steps.map((s, index) => {
          const mark = STEP_MARKS[s.status] || { label: s.status, color: 'default' }
          return (
            <Stack key={`${s.stepId}-${steps.length - index}`} direction="row" spacing={1} alignItems="flex-start">
              <Chip size="small" label={mark.label} color={mark.color} sx={{ minWidth: 68, flexShrink: 0 }} />
              <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                {s.detail}
                <Typography component="span" variant="caption" color="text.secondary">
                  {` · ${s.stepId}${s.requirementId ? ` ${s.requirementId}` : ''}`}
                </Typography>
              </Typography>
            </Stack>
          )
        })}
      </Stack>
    </Box>
  )
}

function MachineList({ run }) {
  const machines = run.devices || []
  if (!machines.length) return null
  return (
    <Box data-testid="venue-simulator-machines">
      <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 0.75 }}>{`Simulated machines · ${machines.length}`}</Typography>
      <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ maxHeight: 120, overflow: 'auto' }}>
        {machines.map((m) => (
          <Chip key={m.instanceId} size="small" variant="outlined" label={m.displayName || m.instanceId} title={m.instanceId} />
        ))}
      </Stack>
    </Box>
  )
}

function RemovalDialog({ request, onClose, onConfirm }) {
  const stopping = request?.kind === 'stop'
  return (
    <Dialog open={Boolean(request)} onClose={onClose} aria-labelledby="sim-removal-title" data-testid="venue-simulator-confirm">
      <DialogTitle id="sim-removal-title">{stopping ? 'Stop this run?' : 'Remove this run’s records?'}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {`The players, bookings, sessions, and machines that ${request?.run?.runId} made at ${request?.run?.venueId} are deleted, and what it changed is put back. This cannot be undone.`}
          {stopping ? ' To look at them first, keep the records and remove them later from Recent runs.' : ''}
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button onClick={onClose} sx={{ minHeight: 44 }}>Cancel</Button>
        {stopping ? <Button onClick={() => onConfirm({ keepRecords: true })} sx={{ minHeight: 44 }}>Stop and keep records</Button> : null}
        <Button color="error" variant="contained" onClick={() => onConfirm({})} sx={{ minHeight: 44 }} data-testid="venue-simulator-confirm-remove">
          {stopping ? 'Stop and remove records' : 'Remove records'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default function VenueSimulatorPage() {
  const { user } = useAuth()
  const canUse = cloudCapabilities(user).cloudAdmin
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [presets, setPresets] = useState([])
  const [fieldCatalog, setFieldCatalog] = useState([])
  const [defaultConfig, setDefaultConfig] = useState(null)
  const [modeDirectors, setModeDirectors] = useState(MODE_FALLBACK)
  const [runs, setRuns] = useState([])
  const [targets, setTargets] = useState([])
  const [speeds, setSpeeds] = useState(DEFAULT_SPEEDS)
  const [removal, setRemoval] = useState(null)
  const [savedConfigs, setSavedConfigs] = useState([])
  const [modeId, setModeId] = useState('booking')
  const [presetId, setPresetId] = useState('booking.happy-path')
  const [config, setConfig] = useState(null)
  const [configName, setConfigName] = useState('')
  const [selectedSavedId, setSelectedSavedId] = useState('')
  const [speed, setSpeed] = useState(10)
  const [clockMode, setClockMode] = useState('accelerated')
  const [busy, setBusy] = useState('')
  const [liveRun, setLiveRun] = useState(null)
  const [expanded, setExpanded] = useState(['Fleet'])

  const sections = useMemo(
    () => settingSections(fieldCatalog, modeId),
    [fieldCatalog, modeId],
  )
  const venueOptions = useMemo(() => targetsForMode(targets, modeId), [targets, modeId])
  const activeModeId = liveRun?.profile || modeId
  const injectActions = useMemo(
    () => INJECT_ACTIONS.filter((item) => appliesToMode(item, activeModeId)),
    [activeModeId],
  )
  const mode = modeDirectors.find((m) => m.modeId === modeId) || MODE_FALLBACK[0]
  const modePresets = useMemo(
    () => presets.filter((p) => (p.profile || p.config?.target?.expectedProfile) === modeId),
    [presets, modeId],
  )
  const modeSavedConfigs = useMemo(
    () => savedConfigs.filter((row) => {
      const profile = row.config?.target?.expectedProfile
        || presets.find((p) => p.presetId === row.presetId)?.profile
      return !profile || profile === modeId
    }),
    [savedConfigs, presets, modeId],
  )
  const selectedPreset = presets.find((p) => p.presetId === presetId)
  const isLive = runTakesCommands(liveRun)
  const isBatch = config?.execution?.mode === 'batch'
  const unfinished = Boolean(liveRun) && !runEnded(liveRun) && !runAbandoned(liveRun)
  const simMs = liveRun?.clock?.simElapsedMs || 0
  const progress = runProgress(liveRun)

  const applyPreset = useCallback((id, defaults, list) => {
    const preset = list.find((p) => p.presetId === id)
    setPresetId(id)
    setConfig(deepMerge(defaults || {}, preset?.config || {}))
  }, [])

  const load = useCallback(async () => {
    if (!canUse) {
      setLoading(false)
      return
    }
    setLoading(true)
    const [sc, rn, cf] = await Promise.all([
      listVenueSimulatorScenarios(),
      listVenueSimulatorRuns(),
      listVenueSimulatorConfigs(),
    ])
    setLoading(false)
    if (sc.error) {
      setError(sc.error || 'Could not load simulator catalog')
      return
    }
    const catalog = sc.data?.fieldCatalog || []
    const defaults = sc.data?.defaultConfig || null
    const presetList = sc.data?.presets || []
    setFieldCatalog(catalog)
    setDefaultConfig(defaults)
    setPresets(presetList)
    setModeDirectors(sc.data?.modeDirectors?.length ? sc.data.modeDirectors : MODE_FALLBACK)
    const rows = rn.data?.runs || []
    setRuns(rows)
    setTargets(sc.data?.targets || [])
    if (sc.data?.speeds?.length) setSpeeds(sc.data.speeds)
    setSavedConfigs(cf.error ? [] : (cf.data?.configs || []))
    const active = rows.find((r) => !runEnded(r) && !runAbandoned(r))
    if (active) {
      setLiveRun(active)
      if (active.profile) setModeId(active.profile)
      if (active.presetId) setPresetId(active.presetId)
      const savedId = active.configId || ''
      setSelectedSavedId(savedId)
      const savedRow = savedId
        ? (cf.error ? [] : (cf.data?.configs || [])).find((row) => row.configId === savedId)
        : null
      if (savedRow?.name) setConfigName(savedRow.name)
      const restoredClock = active.clock?.clockMode
        || active.config?.execution?.clockMode
        || 'accelerated'
      // The playbook speed is what Update saves. The live clock can differ after the
      // director speed chips, and must not write back over the playbook.
      const savedSpeed = Number(savedRow?.config?.execution?.speed)
      const playbookSpeed = Number.isFinite(savedSpeed) && savedSpeed >= 1
        ? savedSpeed
        : (Number(active.config?.execution?.speed) || 10)
      const playbookClock = savedRow?.config?.execution?.clockMode
        || active.config?.execution?.clockMode
        || restoredClock
      setClockMode(playbookClock)
      setSpeed(playbookSpeed)
      setConfig(deepMerge(defaults || {}, {
        ...(active.config || {}),
        target: {
          ...(active.config?.target || {}),
          venueId: active.venueId || active.config?.target?.venueId,
          expectedProfile: active.profile || active.config?.target?.expectedProfile,
        },
        execution: {
          ...(active.config?.execution || {}),
          clockMode: playbookClock,
          speed: playbookSpeed,
        },
      }))
    } else {
      // Keep showing the run that just ended: its results say what happened.
      setLiveRun((prev) => (prev && rows.find((r) => r.runId === prev.runId)) || null)
      setConfig((prev) => {
        if (prev || !defaults) return prev
        const initialId = presetList.find((p) => p.presetId === 'booking.happy-path')?.presetId || presetList[0]?.presetId || 'custom'
        const preset = presetList.find((p) => p.presetId === initialId)
        setPresetId(initialId)
        setModeId(preset?.profile || 'booking')
        return deepMerge(defaults, {
          ...(preset?.config || {}),
          execution: { mode: 'live', clockMode: 'accelerated', speed: 10 },
        })
      })
    }
  }, [canUse])

  useEffect(() => { load() }, [load])

  // A live run moves on the server. These requests keep this page up to date, and restart the server
  // side of the run if it has gone quiet.
  const moving = runIsMoving(liveRun) && !runAbandoned(liveRun)
  const watchedId = moving ? liveRun.runId : null
  const watchedBatch = liveRun?.executionMode === 'batch'
  useEffect(() => {
    if (!watchedId) return undefined
    return createRunLoop({
      ask: async () => {
        const res = await (watchedBatch ? getVenueSimulatorRun(watchedId) : tickVenueSimulatorRun(watchedId))
        if (!res.error && runAbandoned(res.data?.run)) return { error: 'This run did not finish on the server. Remove it and start again.' }
        return res
      },
      onRun: setLiveRun,
      onError: setError,
      onEnd: (run) => {
        setNotice(runNotice(run))
        load()
      },
    })
  }, [watchedId, watchedBatch, load])

  const playbookValue = selectedSavedId ? `saved:${selectedSavedId}` : `preset:${presetId}`
  const playbookHelp = selectedSavedId
    ? 'Your saved playbook. Save updates it. Pick a built-in playbook first if you want to save a separate copy.'
    : (selectedPreset?.description || 'Built-in starter for this venue mode. Fine-tune below, then Save if you want to reuse it.')

  function onModeSelect(nextMode) {
    setModeId(nextMode)
    const first = presets.find((p) => (p.profile || p.config?.target?.expectedProfile) === nextMode)
    if (first && defaultConfig) {
      setSelectedSavedId('')
      setConfigName('')
      applyPreset(first.presetId, defaultConfig, presets)
      setConfig((prev) => deepMerge(prev || defaultConfig, {
        target: { expectedProfile: nextMode },
        execution: { mode: config?.execution?.mode || 'live', clockMode, speed },
      }))
    } else if (config) {
      setConfig((prev) => setByPath(prev, 'target.expectedProfile', nextMode))
    }
  }

  function onPlaybookChange(value) {
    if (!defaultConfig) return
    if (String(value).startsWith('saved:')) {
      onLoadSaved(String(value).slice('saved:'.length))
      return
    }
    const id = String(value).startsWith('preset:') ? String(value).slice('preset:'.length) : value
    setSelectedSavedId('')
    setConfigName('')
    applyPreset(id, defaultConfig, presets)
    const preset = presets.find((p) => p.presetId === id)
    if (preset?.profile) setModeId(preset.profile)
  }

  function patchField(path, value) {
    setConfig((prev) => setByPath(prev || defaultConfig || {}, path, value))
  }

  async function onStart() {
    if (!config) return
    setBusy('start')
    setError('')
    setNotice(null)
    const timing = playbookTiming()
    const execution = { mode: isBatch ? 'batch' : 'live', ...timing }
    const venueId = String(config.target?.venueId || '').trim()
    const sentAt = Date.now()
    const res = await startVenueSimulatorRun({
      presetId,
      scenarioId: presetId,
      configId: selectedSavedId || undefined,
      venueId,
      executionMode: execution.mode,
      clockMode: timing.clockMode,
      speed: timing.speed,
      config: deepMerge(config, { target: { venueId, expectedProfile: modeId }, execution }),
    })
    let run = res.data?.run || null
    if (requestCutOff(res)) {
      // Setting up a large run can outlast the request. The run carries on, so find it. The server
      // clock may be a little behind this one.
      const listed = await listVenueSimulatorRuns()
      run = findStartedRun(listed.data?.runs, venueId, sentAt - 15_000)
    }
    setBusy('')
    if (!run) {
      setError(res.error || 'Start failed')
      return
    }
    setLiveRun(run)
    setNotice(runNotice(run))
    await load()
  }

  async function onControl(action, extra = {}) {
    if (!liveRun?.runId) return
    setBusy(action)
    const res = await controlVenueSimulatorRun(liveRun.runId, { action, ...extra })
    setBusy('')
    if (res.error) {
      setError(res.error || 'Control failed')
      return
    }
    setLiveRun(res.data?.run || null)
    if (runEnded(res.data?.run)) {
      setNotice(runNotice(res.data?.run))
      await load()
    }
  }

  async function onInject(action) {
    if (!liveRun?.runId) return
    setBusy(`inject-${action}`)
    const res = await injectVenueSimulatorEvent(liveRun.runId, { action })
    setBusy('')
    if (res.error) {
      setError(res.error || 'Inject failed')
      return
    }
    const run = res.data?.run || null
    setLiveRun(run)
    if (runEnded(run)) {
      setNotice(runNotice(run))
      await load()
      return
    }
    const last = (run?.log || []).at(-1)
    const label = INJECT_ACTIONS.find((item) => item.action === action)?.label || action
    setNotice({
      severity: { done: 'success', failed: 'error' }[last?.state] || 'info',
      text: `${label}: ${last?.detail || res.data?.message || ''}`,
    })
  }

  async function onStopLive({ keepRecords = false } = {}) {
    if (!liveRun?.runId) return
    setBusy('stop')
    const res = await stopVenueSimulatorRun(liveRun.runId, keepRecords ? { keepRecords } : {})
    setBusy('')
    if (res.error) {
      setError(res.error || 'Stop failed')
      return
    }
    setLiveRun(res.data?.run || null)
    // Stop removes the run's records so the next run on this venue starts from a known
    // baseline. A big run can leave some behind; the server says how many.
    setNotice({ severity: res.data?.complete === false ? 'warning' : 'success', text: res.data?.message || 'Run stopped' })
    await load()
  }

  async function onReset(runId) {
    setBusy(`reset-${runId}`)
    // Reset is resumable: the server removes what it can inside the gateway's limit and
    // asks to be called again, so drive it to completion here.
    const res = await resetVenueSimulatorRunFully(runId)
    setBusy('')
    if (res.error) {
      setError(res.error || 'Reset failed')
      return
    }
    if (liveRun?.runId === runId) setLiveRun(null)
    setNotice(res.data?.exhausted
      ? { severity: 'warning', text: `Some records of ${runId} are left. Remove it again.` }
      : { severity: 'success', text: `Removed the records of ${runId}` })
    await load()
  }

  function playbookTiming(source = config) {
    const fromConfig = Number(source?.execution?.speed)
    const nextSpeed = Number.isFinite(fromConfig) && fromConfig >= 1 ? fromConfig : speed
    const nextClock = source?.execution?.clockMode || clockMode
    return { speed: nextSpeed, clockMode: nextClock }
  }

  async function onSaveConfig() {
    if (!config) return
    const name = configName.trim() || selectedPreset?.label || `${mode.label} playbook`
    const timing = playbookTiming()
    setBusy('save')
    const res = await saveVenueSimulatorConfig({
      configId: selectedSavedId || undefined,
      name,
      presetId,
      config: deepMerge(config, {
        target: { expectedProfile: modeId },
        execution: { mode: isBatch ? 'batch' : 'live', ...timing },
      }),
    })
    setBusy('')
    if (res.error) {
      setError(res.error || 'Save failed')
      return
    }
    setSelectedSavedId(res.data?.config?.configId || '')
    setConfigName(res.data?.config?.name || name)
    setNotice({ severity: 'success', text: `Saved “${res.data?.config?.name || name}”` })
    await load()
  }

  async function onDeleteSaved() {
    if (!selectedSavedId) return
    setBusy('delete-config')
    const res = await deleteVenueSimulatorConfig(selectedSavedId)
    setBusy('')
    if (res.error) {
      setError(res.error || 'Delete failed')
      return
    }
    setSelectedSavedId('')
    setConfigName('')
    setNotice({ severity: 'success', text: 'Saved configuration deleted' })
    await load()
  }

  function onLoadSaved(configId) {
    const saved = savedConfigs.find((row) => row.configId === configId)
    if (!saved?.config) return
    setSelectedSavedId(configId)
    setConfigName(saved.name || '')
    setPresetId(saved.presetId || 'custom')
    const loaded = deepMerge(defaultConfig || {}, saved.config)
    setConfig(loaded)
    const loadedSpeed = Number(loaded?.execution?.speed)
    if (Number.isFinite(loadedSpeed) && loadedSpeed >= 1) setSpeed(loadedSpeed)
    if (loaded?.execution?.clockMode) setClockMode(loaded.execution.clockMode)
    const profile = saved.config?.target?.expectedProfile || presets.find((p) => p.presetId === saved.presetId)?.profile
    if (profile) setModeId(profile)
    setNotice({ severity: 'success', text: `Loaded “${saved.name}”` })
  }

  const venueId = String(config?.target?.venueId || '')

  if (!canUse) {
    return (
      <PageScaffold title="Venue Simulator" description="Cloud-admin operational director (FR-SW-CFG-011).">
        <Alert severity="warning">Cloud Administrator access is required for the Venue Operational Simulator.</Alert>
      </PageScaffold>
    )
  }

  return (
    <PageScaffold
      title="Venue Simulator"
      description="Direct realtime venue operations by mode — watch the grid, queue, and machines respond as the script plays."
    >
      {error ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{String(error)}</Alert> : null}
      {notice ? (
        <Alert severity={notice.severity} sx={{ mb: 2 }} onClose={() => setNotice(null)} data-testid="venue-simulator-notice">
          {notice.text}
          {(notice.lines || []).slice(0, 6).map((line, index) => (
            <Typography key={`${index}-${line}`} variant="body2">{line}</Typography>
          ))}
        </Alert>
      ) : null}
      <RemovalDialog
        request={removal}
        onClose={() => setRemoval(null)}
        onConfirm={(options) => {
          const { kind, run } = removal
          setRemoval(null)
          if (kind === 'stop') onStopLive(options)
          else onReset(run.runId)
        }}
      />

      <Box
        sx={{
          mb: 2.5,
          p: { xs: 1.5, md: 2 },
          borderRadius: 2.5,
          border: '1px solid',
          borderColor: 'divider',
          background: `radial-gradient(1200px 280px at 10% -20%, ${mode.color}26, transparent 60%), linear-gradient(180deg, rgba(255,255,255,0.04), transparent)`,
        }}
      >
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={1} sx={{ mb: 1.5 }}>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
              Rehearse {mode.label}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Watch: {(mode.watch || []).join(' · ')}
            </Typography>
          </Box>
        </Stack>
        <Box
          sx={{
            display: 'grid',
            gap: 1.25,
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' },
          }}
        >
          {modeDirectors.map((m) => (
            <ModeCard key={m.modeId} mode={m} selected={m.modeId === modeId} onSelect={onModeSelect} />
          ))}
        </Box>
      </Box>

      <Stack direction={{ xs: 'column', xl: 'row' }} spacing={2} alignItems="stretch">
        <Box sx={{ flex: '1.1 1 520px', minWidth: 0 }}>
          <Box
            sx={{
              p: 2,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'rgba(255,255,255,0.02)',
              mb: 2,
            }}
            data-testid="venue-simulator-config"
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1 }}>Playbook</Typography>
            <Stack spacing={1.5}>
              <FormControl size="small" fullWidth>
                <InputLabel id="sim-playbook-label">Playbook</InputLabel>
                <Select
                  labelId="sim-playbook-label"
                  label="Playbook"
                  value={playbookValue}
                  onChange={(e) => onPlaybookChange(e.target.value)}
                  data-testid="venue-simulator-scenario"
                >
                  <ListSubheader disableSticky>Built-in</ListSubheader>
                  {(modePresets.length ? modePresets : presets).map((p) => (
                    <MenuItem key={`preset:${p.presetId}`} value={`preset:${p.presetId}`}>
                      {p.label || p.presetId}
                    </MenuItem>
                  ))}
                  <ListSubheader disableSticky>Saved</ListSubheader>
                  {modeSavedConfigs.length ? modeSavedConfigs.map((row) => (
                    <MenuItem key={`saved:${row.configId}`} value={`saved:${row.configId}`}>
                      {row.name || row.configId}
                    </MenuItem>
                  )) : (
                    <MenuItem disabled value="saved:none">
                      No saved playbooks yet
                    </MenuItem>
                  )}
                </Select>
                <FieldHelp text={playbookHelp} />
              </FormControl>

              <Autocomplete
                freeSolo
                options={venueOptions}
                getOptionLabel={(option) => (typeof option === 'string' ? option : option.venueId)}
                isOptionEqualToValue={(option, value) => option.venueId === (value?.venueId ?? value)}
                filterOptions={(options, { inputValue }) => {
                  const typed = inputValue.trim().toLowerCase()
                  // The box already holds a venue when it opens: offer them all.
                  if (!typed || options.some((o) => o.venueId.toLowerCase() === typed)) return options
                  return options.filter((o) => `${o.name} ${o.venueId}`.toLowerCase().includes(typed))
                }}
                value={venueId}
                inputValue={venueId}
                onInputChange={(_, value) => patchField('target.venueId', value)}
                renderOption={({ key, ...props }, option) => (
                  <li key={option.venueId} {...props}>
                    <Box>
                      <Typography variant="body2">{option.name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {[
                          option.venueId,
                          option.exists ? null : 'made by the run',
                          option.activeRun ? `in use by ${option.activeRun.runId}` : null,
                        ].filter(Boolean).join(' · ')}
                      </Typography>
                    </Box>
                  </li>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    size="small"
                    label="Venue"
                    helperText="Pick a test venue, or type a new ID and the run makes the venue. Customer venues are not offered."
                    FormHelperTextProps={{ sx: { mx: 0, mt: 0.5, lineHeight: 1.35 } }}
                    inputProps={{ ...params.inputProps, 'data-testid': 'sim-field-target.venueId' }}
                  />
                )}
              />

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <FormControl size="small" fullWidth>
                  <InputLabel id="sim-run-type-label">Run type</InputLabel>
                  <Select
                    labelId="sim-run-type-label"
                    label="Run type"
                    value={isBatch ? 'batch' : 'live'}
                    onChange={(e) => patchField('execution.mode', e.target.value)}
                    data-testid="venue-simulator-run-type"
                  >
                    <MenuItem value="live">Live</MenuItem>
                    <MenuItem value="batch">Batch</MenuItem>
                  </Select>
                  <FieldHelp text={isBatch ? 'Plays every step at once and shows the result.' : 'Plays timed steps you can watch and control.'} />
                </FormControl>
                {isBatch ? null : (
                  <FormControl size="small" fullWidth>
                    <InputLabel id="sim-clock-label">Clock</InputLabel>
                    <Select
                      labelId="sim-clock-label"
                      label="Clock"
                      value={playbookTiming().clockMode}
                      onChange={(e) => {
                        setClockMode(e.target.value)
                        patchField('execution.clockMode', e.target.value)
                      }}
                    >
                      {CLOCKS.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
                    </Select>
                    <FieldHelp text="Stepped moves only when you press Step." />
                  </FormControl>
                )}
                {isBatch || playbookTiming().clockMode !== 'accelerated' ? null : (
                  <FormControl size="small" fullWidth>
                    <InputLabel id="sim-speed-label">Speed</InputLabel>
                    <Select
                      labelId="sim-speed-label"
                      label="Speed"
                      value={speeds.includes(playbookTiming().speed) ? playbookTiming().speed : ''}
                      onChange={(e) => {
                        setSpeed(e.target.value)
                        patchField('execution.speed', e.target.value)
                      }}
                      data-testid="venue-simulator-speed"
                    >
                      {speeds.map((v) => <MenuItem key={v} value={v}>{`${v}×`}</MenuItem>)}
                    </Select>
                    <FieldHelp text="Simulated seconds in each real second." />
                  </FormControl>
                )}
              </Stack>

              <TextField
                size="small"
                fullWidth
                label={selectedSavedId ? 'Playbook name' : 'Name when saving'}
                helperText={selectedSavedId
                  ? 'Rename and Save to update this saved playbook.'
                  : 'Optional. Used when you Save a reusable copy of these settings.'}
                FormHelperTextProps={{ sx: { mx: 0, mt: 0.5, lineHeight: 1.35 } }}
                value={configName}
                onChange={(e) => setConfigName(e.target.value)}
                inputProps={{ 'data-testid': 'venue-simulator-config-name' }}
              />

              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button
                  variant="contained"
                  startIcon={<PlayArrowIcon />}
                  disabled={!venueId.trim() || busy === 'start' || loading || unfinished}
                  onClick={onStart}
                  data-testid="venue-simulator-start"
                  sx={{ bgcolor: mode.color, '&:hover': { bgcolor: mode.color } }}
                >
                  {busy === 'start' ? 'Starting…' : isBatch ? 'Start batch run' : 'Start live run'}
                </Button>
                <Button variant="outlined" startIcon={<SaveOutlinedIcon />} disabled={!config || busy !== ''} onClick={onSaveConfig} data-testid="venue-simulator-save-config">
                  {selectedSavedId ? 'Update' : 'Save'}
                </Button>
                <Button variant="outlined" color="warning" startIcon={<DeleteOutlineIcon />} disabled={!selectedSavedId || busy !== ''} onClick={onDeleteSaved} data-testid="venue-simulator-delete-config">
                  Delete
                </Button>
                <Button
                  variant="text"
                  startIcon={<RestartAltIcon />}
                  disabled={!defaultConfig || busy !== ''}
                  onClick={() => {
                    applyPreset(presetId, defaultConfig, presets)
                    setSelectedSavedId('')
                    setConfigName('')
                    setNotice({ severity: 'success', text: 'Reset to built-in playbook' })
                  }}
                >
                  Reset fields
                </Button>
              </Stack>
            </Stack>
          </Box>

          <Box sx={{ borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.02)', p: 1 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 800, px: 1, pt: 1, mb: 1 }}>Fine tune</Typography>
            {loading && !config ? <CircularProgress size={22} sx={{ m: 1 }} /> : null}
            {config && sections.map(({ section, fields }) => (
              <Accordion
                key={section}
                disableGutters
                elevation={0}
                expanded={expanded.includes(section)}
                onChange={(_, isOpen) => {
                  setExpanded((prev) => (isOpen ? [...prev, section] : prev.filter((s) => s !== section)))
                }}
                sx={{ bgcolor: 'transparent', '&:before': { display: 'none' } }}
              >
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{section}</Typography>
                </AccordionSummary>
                <AccordionDetails>
                  <Stack spacing={1.25}>
                    {fields.map((field) => (
                      <ConfigField
                        key={field.path}
                        field={field}
                        value={getByPath(config, field.path)}
                        onChange={(v) => patchField(field.path, v)}
                      />
                    ))}
                  </Stack>
                </AccordionDetails>
              </Accordion>
            ))}
          </Box>
        </Box>

        <Box sx={{ flex: '1 1 480px', minWidth: 0 }}>
          <Box
            sx={{
              p: 2,
              borderRadius: 2,
              border: '1px solid',
              borderColor: isLive ? mode.color : 'divider',
              background: isLive
                ? `linear-gradient(160deg, ${mode.color}18, transparent 45%), rgba(255,255,255,0.02)`
                : 'rgba(255,255,255,0.02)',
              mb: 2,
              minHeight: 360,
            }}
            data-testid="venue-simulator-director"
          >
            {!liveRun ? (
              <Stack spacing={1} sx={{ py: 6, alignItems: 'center', textAlign: 'center' }}>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>No run</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 360 }}>
                  Choose a venue type and a playbook, then start a run. A live run plays desk and machine actions you can watch on the venue’s own screens.
                </Typography>
              </Stack>
            ) : (
              <Stack spacing={1.75}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Box>
                    <Chip size="small" label={statusWord(liveRun)} color={statusColor(liveRun)} data-testid="venue-simulator-status" />
                    <Typography variant="h5" sx={{ fontWeight: 800, fontFamily: 'monospace' }}>
                      {formatSimClock(simMs)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {liveRun.script?.title || liveRun.runId} · {liveRun.venueId}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.5}>
                    {liveRun.status === 'paused' ? (
                      <Tooltip title="Resume">
                        <IconButton color="primary" aria-label="Resume" onClick={() => onControl('resume')} disabled={busy !== ''}><PlayArrowIcon /></IconButton>
                      </Tooltip>
                    ) : (
                      <Tooltip title="Pause">
                        <IconButton aria-label="Pause" onClick={() => onControl('pause')} disabled={!isLive || busy !== ''}><PauseIcon /></IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title="Step next event">
                      <IconButton aria-label="Step next event" onClick={() => onControl('step')} disabled={busy !== '' || !isLive}>
                        <SkipNextIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Jump to end">
                      <IconButton aria-label="Jump to end" onClick={() => onControl('jump', { toSec: lastEventSec(liveRun) })} disabled={busy !== '' || !isLive}>
                        <FastForwardIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Stop">
                      <IconButton color="warning" aria-label="Stop" onClick={() => setRemoval({ kind: 'stop', run: liveRun })} disabled={busy !== '' || !unfinished}>
                        <StopIcon />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Stack>

                <LinearProgress aria-label="Run progress" variant="determinate" value={progress} sx={{ height: 8, borderRadius: 99, bgcolor: 'rgba(255,255,255,0.06)', '& .MuiLinearProgress-bar': { bgcolor: mode.color } }} />

                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ display: isLive ? 'flex' : 'none' }}>
                  <Typography variant="caption" color="text.secondary">Speed</Typography>
                  {speeds.map((value) => (
                    <Chip
                      key={value}
                      size="small"
                      label={`${value}×`}
                      color={Number(liveRun?.clock?.speed) === value ? 'primary' : 'default'}
                      variant={Number(liveRun?.clock?.speed) === value ? 'filled' : 'outlined'}
                      onClick={() => onControl('setSpeed', { speed: value, clockMode: value === 1 ? 'realtime' : 'accelerated' })}
                      disabled={!isLive || busy !== ''}
                    />
                  ))}
                </Stack>

                <StepList run={liveRun} />
                <MachineList run={liveRun} />

                <Divider />
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Timeline</Typography>
                <Timeline script={liveRun.script} simElapsedMs={simMs} accent={mode.color} />

                <Divider />
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Add an event now</Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {injectActions.map((item) => (
                    <Button
                      key={item.action}
                      size="small"
                      variant="outlined"
                      disabled={!isLive || busy !== ''}
                      onClick={() => onInject(item.action)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </Stack>

                {liveRun.clock?.skippedMs > 0 ? (
                  <Alert severity="info" variant="outlined" data-testid="venue-simulator-held">
                    The run stood still for {Math.round(liveRun.clock.skippedMs / 1000)} seconds. That
                    time is not counted, and the steps still run in order.
                  </Alert>
                ) : null}

                {(liveRun.log || []).length ? (
                  <Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 0.75 }}>
                      Event log
                      {liveRun.logArchived ? ` · newest ${(liveRun.log || []).length} of ${(liveRun.logTotal || 0) + (liveRun.log || []).length}` : ''}
                    </Typography>
                    <Stack spacing={0.5} sx={{ maxHeight: 160, overflow: 'auto' }}>
                      {[...(liveRun.log || [])].slice(-12).reverse().map((row, index) => (
                        <Typography key={`${row.at}-${index}`} variant="caption" sx={{ fontFamily: 'monospace' }}>
                          {formatSimClock(row.simElapsedMs)} · {{ done: 'OK', skipped: 'SKIPPED', refused: 'REFUSED' }[row.state] || (row.ok ? 'OK' : 'FAIL')}
                          {row.stepId ? ` · ${row.stepId}` : ''}
                          {row.requirementId ? ` ${row.requirementId}` : ''}
                          {' · '}{row.label || row.action} — {row.detail}
                        </Typography>
                      ))}
                    </Stack>
                  </Box>
                ) : null}
              </Stack>
            )}
          </Box>

          <Box sx={{ p: 2, borderRadius: 2, border: '1px solid', borderColor: 'divider', bgcolor: 'rgba(255,255,255,0.02)' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>Recent runs</Typography>
            <Stack spacing={1} data-testid="venue-simulator-runs">
              {runs.slice(0, 8).map((row) => (row.runId === liveRun?.runId ? liveRun : row)).map((run) => (
                <Stack
                  key={run.runId}
                  direction="row"
                  spacing={1}
                  alignItems="center"
                  sx={{
                    p: 1,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: liveRun?.runId === run.runId ? mode.color : 'divider',
                    cursor: 'pointer',
                  }}
                  onClick={() => setLiveRun(run)}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: 12 }}>{run.runId}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {presets.find((p) => p.presetId === run.presetId)?.label || run.presetId || run.scenarioId} · {run.venueId} · {run.executionMode === 'live' ? 'Live' : 'Batch'}
                    </Typography>
                  </Box>
                  <Chip size="small" label={statusWord(run)} color={statusColor(run)} />
                  <Button size="small" disabled={busy.startsWith('reset') || run.status === 'reset'} aria-label={`Remove ${run.runId}`} onClick={(e) => { e.stopPropagation(); setRemoval({ kind: 'remove', run }) }}>
                    Remove
                  </Button>
                </Stack>
              ))}
              {!runs.length ? <Typography color="text.secondary">No runs yet.</Typography> : null}
            </Stack>
          </Box>
        </Box>
      </Stack>
    </PageScaffold>
  )
}
