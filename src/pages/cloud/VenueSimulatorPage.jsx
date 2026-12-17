import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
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
  Slider,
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
  controlVenueSimulatorRun,
  deleteVenueSimulatorConfig,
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

/** How often the console advances a live run. */
const TICK_INTERVAL_MS = 1000
/** Failed ticks before the console stops advancing and hands back to the operator. */
const TICK_MAX_FAILURES = 5
/** Longest gap the backoff will wait between retries. */
const TICK_BACKOFF_CEILING_MS = 15000

function appliesToMode(entry, modeId) {
  if (!entry?.modes || !entry.modes.length) return true
  return entry.modes.includes(modeId)
}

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

function groupCatalog(fieldCatalog) {
  const sections = []
  const map = new Map()
  for (const field of fieldCatalog || []) {
    if (!map.has(field.section)) {
      const entry = { section: field.section, fields: [] }
      map.set(field.section, entry)
      sections.push(entry)
    }
    map.get(field.section).fields.push(field)
  }
  return sections
}

function formatSimClock(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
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
      onClick={() => onSelect(mode.modeId)}
      data-testid={`sim-mode-${mode.modeId}`}
      sx={{
        textAlign: 'left',
        cursor: 'pointer',
        border: '1px solid',
        borderColor: selected ? mode.color : 'divider',
        background: selected
          ? `linear-gradient(145deg, ${mode.color}22 0%, transparent 55%), rgba(255,255,255,0.03)`
          : 'rgba(255,255,255,0.02)',
        borderRadius: 2,
        p: 1.75,
        minHeight: 112,
        transition: 'transform 180ms ease, border-color 180ms ease, background 180ms ease',
        transform: selected ? 'translateY(-2px)' : 'none',
        boxShadow: selected ? `0 10px 28px ${mode.color}33` : 'none',
        '&:hover': {
          borderColor: mode.color,
          transform: 'translateY(-2px)',
        },
      }}
    >
      <Typography variant="overline" sx={{ color: mode.color, letterSpacing: 1.2, fontWeight: 700 }}>
        {mode.modeId.replace('_', ' ')}
      </Typography>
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
          const tone = evt.status === 'done' ? 'success' : evt.status === 'failed' ? 'error' : due ? 'warning' : 'default'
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
              <Typography variant="caption" sx={{ fontFamily: 'monospace', width: 44, flexShrink: 0 }}>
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

export default function VenueSimulatorPage() {
  const { user } = useAuth()
  const canUse = cloudCapabilities(user).cloudAdmin
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [presets, setPresets] = useState([])
  const [fieldCatalog, setFieldCatalog] = useState([])
  const [defaultConfig, setDefaultConfig] = useState(null)
  const [modeDirectors, setModeDirectors] = useState(MODE_FALLBACK)
  const [runs, setRuns] = useState([])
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
  const [expanded, setExpanded] = useState(['Target', 'Fleet', 'Booking / check-in', 'Execution'])

  const sections = useMemo(
    () => groupCatalog((fieldCatalog || []).filter((field) => appliesToMode(field, modeId))),
    [fieldCatalog, modeId],
  )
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
  const isLive = liveRun && ['live', 'paused'].includes(liveRun.status)
  const simMs = liveRun?.clock?.simElapsedMs || 0
  const progress = useMemo(() => {
    const events = liveRun?.script?.events || []
    if (!events.length) return 0
    const done = events.filter((e) => e.status === 'done' || e.status === 'failed').length
    return Math.round((done / events.length) * 100)
  }, [liveRun])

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
      setError(sc.error?.message || sc.error?.error || sc.error || 'Could not load simulator catalog')
      return
    }
    const catalog = sc.data?.fieldCatalog || []
    const defaults = sc.data?.defaultConfig || null
    const presetList = sc.data?.presets || []
    setFieldCatalog(catalog)
    setDefaultConfig(defaults)
    setPresets(presetList)
    setModeDirectors(sc.data?.modeDirectors?.length ? sc.data.modeDirectors : MODE_FALLBACK)
    setRuns(rn.data?.runs || [])
    setSavedConfigs(cf.error ? [] : (cf.data?.configs || []))
    const active = (rn.data?.runs || []).find((r) => ['live', 'paused'].includes(r.status))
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
          mode: 'live',
          clockMode: playbookClock,
          speed: playbookSpeed,
        },
      }))
    } else {
      setLiveRun(null)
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

  /**
   * Refresh the live run while this page is open.
   *
   * The API schedules the next tick itself after start, resume, and each advance, so
   * closing this page does not hold the run. This loop still ticks while the tab is
   * visible: it updates the screen, and a tick that lands restarts the server chain if
   * that chain has stopped. It does not hammer a failing tick, and it does not run while
   * the tab is hidden.
   */
  useEffect(() => {
    if (!isLive || liveRun?.clock?.clockMode === 'stepped' || liveRun?.status === 'paused') return undefined
    let cancelled = false
    let inFlight = false
    let failures = 0
    let timer = null

    const schedule = (delayMs) => {
      if (cancelled) return
      timer = setTimeout(run, delayMs)
    }

    async function run() {
      if (cancelled || inFlight || !liveRun?.runId) return
      if (typeof document !== 'undefined' && document.hidden) {
        // Hold until the tab is visible again; visibilitychange restarts the loop.
        return
      }
      inFlight = true
      try {
        const res = await tickVenueSimulatorRun(liveRun.runId)
        if (cancelled) return
        if (res.error) {
          failures += 1
          const message = res.error?.message || res.error?.error || res.error || 'Live tick failed'
          if (failures >= TICK_MAX_FAILURES) {
            setError(`${message} — stopped advancing the run after ${failures} failed ticks.`
              + ' Use Resume or Step to try again.')
            return
          }
          setError(`${message} (retrying)`)
          // Back off so a durable failure cannot become a one-per-second error loop.
          schedule(Math.min(TICK_BACKOFF_CEILING_MS, TICK_INTERVAL_MS * (2 ** failures)))
          return
        }
        failures = 0
        setError('')
        setLiveRun(res.data?.run || null)
        if (res.data?.tickBusy) {
          // Another tab, or a tick still in flight, holds the run's lease. Wait it out
          // instead of polling once a second into a response that cannot advance anything;
          // the server reports how long the lease has left.
          const left = Number(res.data.retryAfterMs) || TICK_INTERVAL_MS
          schedule(Math.min(TICK_BACKOFF_CEILING_MS, Math.max(TICK_INTERVAL_MS, left)))
          return
        }
        if (['passed', 'failed', 'stopped'].includes(res.data?.run?.status)) {
          setNote(`Live run ${res.data.run.status}`)
          await load()
          return
        }
        schedule(TICK_INTERVAL_MS)
      } finally {
        inFlight = false
      }
    }

    const onVisible = () => {
      if (!cancelled && !document.hidden && !timer) run()
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisible)
    }
    run()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisible)
      }
    }
  }, [isLive, liveRun?.runId, liveRun?.status, liveRun?.clock?.clockMode, load])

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
        execution: { mode: 'live', clockMode, speed },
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

  async function onStartLive() {
    if (!config) return
    setBusy('start')
    setError('')
    setNote('')
    const timing = playbookTiming()
    const payloadConfig = deepMerge(config, {
      target: { ...config.target, expectedProfile: modeId },
      execution: { mode: 'live', clockMode: timing.clockMode, speed: timing.speed },
    })
    const res = await startVenueSimulatorRun({
      presetId,
      scenarioId: presetId,
      configId: selectedSavedId || undefined,
      venueId: payloadConfig.target?.venueId,
      machineCount: payloadConfig.fleet?.machineCount,
      executionMode: 'live',
      clockMode: timing.clockMode,
      speed: timing.speed,
      config: payloadConfig,
    })
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error?.error || res.error || 'Start failed')
      return
    }
    setLiveRun(res.data?.run || null)
    setNote(`Live director started · ${res.data?.run?.script?.title || 'run'}`)
    await load()
  }

  async function onControl(action, extra = {}) {
    if (!liveRun?.runId) return
    setBusy(action)
    const res = await controlVenueSimulatorRun(liveRun.runId, { action, ...extra })
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error?.error || res.error || 'Control failed')
      return
    }
    setLiveRun(res.data?.run || null)
    if (action !== 'setSpeed' && extra.clockMode) setClockMode(extra.clockMode)
  }

  async function onInject(action) {
    if (!liveRun?.runId) return
    setBusy(`inject-${action}`)
    const res = await injectVenueSimulatorEvent(liveRun.runId, { action })
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error?.error || res.error || 'Inject failed')
      return
    }
    setLiveRun(res.data?.run || null)
    setNote(`Injected ${action}`)
  }

  async function onStopLive() {
    if (!liveRun?.runId) return
    setBusy('stop')
    const res = await stopVenueSimulatorRun(liveRun.runId)
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error || 'Stop failed')
      return
    }
    setLiveRun(res.data?.run || null)
    // Stop removes the run's records so the next run on this venue starts from a known
    // baseline. A big run can leave some behind; the server says how many.
    setNote(res.data?.message || 'Live run stopped')
    await load()
  }

  async function onReset(runId) {
    setBusy(`reset-${runId}`)
    // Reset is resumable: the server removes what it can inside the gateway's limit and
    // asks to be called again, so drive it to completion here.
    const res = await resetVenueSimulatorRunFully(runId)
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error || 'Reset failed')
      return
    }
    if (liveRun?.runId === runId) setLiveRun(null)
    setNote(res.data?.exhausted
      ? `Reset of ${runId} is still finishing; run it again`
      : `Removed records for ${runId}`)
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
        execution: { mode: 'live', clockMode: timing.clockMode, speed: timing.speed },
      }),
    })
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error || 'Save failed')
      return
    }
    setSelectedSavedId(res.data?.config?.configId || '')
    setConfigName(res.data?.config?.name || name)
    setNote(`Saved “${res.data?.config?.name || name}”`)
    await load()
  }

  async function onDeleteSaved() {
    if (!selectedSavedId) return
    setBusy('delete-config')
    const res = await deleteVenueSimulatorConfig(selectedSavedId)
    setBusy('')
    if (res.error) {
      setError(res.error?.message || res.error || 'Delete failed')
      return
    }
    setSelectedSavedId('')
    setConfigName('')
    setNote('Saved configuration deleted')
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
    setNote(`Loaded “${saved.name}”`)
  }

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
      {note ? <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNote('')}>{note}</Alert> : null}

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
            <Typography variant="overline" sx={{ color: mode.color, fontWeight: 700, letterSpacing: 1.4 }}>
              Operational director
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
              Rehearse {mode.label}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Watch: {(mode.watch || []).join(' · ')}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} alignItems="center">
            <Chip label={clockMode} size="small" />
            <Chip label={`${Number(config?.execution?.speed) || speed}×`} size="small" color="primary" variant="outlined" />
          </Stack>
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

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <FormControl size="small" fullWidth>
                  <InputLabel id="sim-clock-label">Clock</InputLabel>
                  <Select
                    labelId="sim-clock-label"
                    label="Clock"
                    value={config?.execution?.clockMode || clockMode}
                    onChange={(e) => {
                      setClockMode(e.target.value)
                      patchField('execution.clockMode', e.target.value)
                    }}
                  >
                    <MenuItem value="accelerated">Accelerated</MenuItem>
                    <MenuItem value="realtime">Realtime</MenuItem>
                    <MenuItem value="stepped">Stepped</MenuItem>
                  </Select>
                  <FieldHelp text="How time advances: faster than real life, wall-clock, or only when you click Step." />
                </FormControl>
                <Box sx={{ flex: 1, px: 1 }}>
                  <Typography variant="caption" color="text.secondary">Speed {Number(config?.execution?.speed) || speed}×</Typography>
                  <Slider
                    min={1}
                    max={60}
                    step={null}
                    marks={[{ value: 1 }, { value: 5 }, { value: 10 }, { value: 30 }, { value: 60 }]}
                    value={Number(config?.execution?.speed) || speed}
                    disabled={(config?.execution?.clockMode || clockMode) === 'stepped'}
                    onChange={(_, v) => {
                      setSpeed(v)
                      patchField('execution.speed', v)
                    }}
                    valueLabelDisplay="auto"
                  />
                  <FieldHelp text="How fast the script plays when the clock is accelerated." />
                </Box>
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
                  disabled={!config?.target?.venueId || busy === 'start' || loading || isLive}
                  onClick={onStartLive}
                  data-testid="venue-simulator-start"
                  sx={{ bgcolor: mode.color, '&:hover': { bgcolor: mode.color } }}
                >
                  Start live run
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
                    setNote('Reset to built-in playbook')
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
                <Typography variant="h6" sx={{ fontWeight: 800 }}>No live run</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 360 }}>
                  Choose a venue mode and playbook, then start a live run. The director seeds the cast, then plays timed desk and machine actions you can watch on venue screens.
                </Typography>
              </Stack>
            ) : (
              <Stack spacing={1.75}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Box>
                    <Typography variant="overline" sx={{ color: mode.color, fontWeight: 700 }}>
                      {liveRun.status}
                    </Typography>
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
                        <IconButton color="primary" onClick={() => onControl('resume')} disabled={busy !== ''}><PlayArrowIcon /></IconButton>
                      </Tooltip>
                    ) : (
                      <Tooltip title="Pause">
                        <IconButton onClick={() => onControl('pause')} disabled={!isLive || busy !== ''}><PauseIcon /></IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title="Step next event">
                      <IconButton onClick={() => onControl('step')} disabled={busy !== '' || ['passed', 'failed', 'stopped'].includes(liveRun.status)}>
                        <SkipNextIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Jump to end">
                      <IconButton onClick={() => onControl('jump', { toSec: 9999 })} disabled={busy !== '' || !isLive}>
                        <FastForwardIcon />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Stop">
                      <IconButton color="warning" onClick={onStopLive} disabled={busy !== '' || ['passed', 'failed', 'stopped', 'reset'].includes(liveRun.status)}>
                        <StopIcon />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Stack>

                <LinearProgress variant="determinate" value={progress} sx={{ height: 8, borderRadius: 99, bgcolor: 'rgba(255,255,255,0.06)', '& .MuiLinearProgress-bar': { bgcolor: mode.color } }} />

                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="caption" color="text.secondary">Speed</Typography>
                  {[1, 5, 10, 30, 60].map((value) => (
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

                <Divider />
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Timeline</Typography>
                <Timeline script={liveRun.script} simElapsedMs={simMs} accent={mode.color} />

                <Divider />
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Inject</Typography>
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
                    The run held for {Math.round(liveRun.clock.skippedMs / 1000)}s of real time
                    while this page was closed or in the background, so no simulated time was
                    banked. Timed steps still fire in order.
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
                          {formatSimClock(row.simElapsedMs)} · {row.ok ? 'OK' : 'FAIL'}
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
              {runs.slice(0, 8).map((run) => (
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
                      {run.presetId || run.scenarioId} · {run.venueId} · {run.executionMode || 'batch'}
                    </Typography>
                  </Box>
                  <Chip size="small" label={run.outcome || run.status} color={run.outcome === 'pass' || run.status === 'passed' || run.status === 'live' ? 'success' : 'default'} />
                  <Button size="small" disabled={busy.startsWith('reset') || run.status === 'reset'} onClick={(e) => { e.stopPropagation(); onReset(run.runId) }}>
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
