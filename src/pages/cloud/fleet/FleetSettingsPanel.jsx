import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Chip,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import {
  createAlertRule,
  createPresetVersion,
  listAlertRules,
  listCatalogModels,
  updateAlertRule,
  updateModelLifecycle,
} from '../../../api/cloud'
import { alertRuleChange, optionChange, presetChange } from './fleetSettings'

const LIFECYCLES = [
  { value: 'in_development', label: 'In development' },
  { value: 'released', label: 'Released' },
  { value: 'superseded', label: 'Superseded' },
  { value: 'withdrawn', label: 'Withdrawn' },
]

const lifecycleLabel = (value) => LIFECYCLES.find((entry) => entry.value === value)?.label || value || 'Released'

function ModelRow({ model, onSaved }) {
  const [lifecycle, setLifecycle] = useState(model.lifecycle || 'released')
  const [form, setForm] = useState({
    maxSpeedMps: model.maxSpeedMps ?? '',
    minHeightM: model.eligibility?.minHeightM ?? '',
    maxHeightM: model.eligibility?.maxHeightM ?? '',
    maxWeightKg: model.eligibility?.maxWeightKg ?? '',
    minAge: model.eligibility?.minAge ?? '',
  })
  const options = Object.entries(model.options || {})
  const [optionForm, setOptionForm] = useState(null)

  const editOption = (name = '', option = null) => setOptionForm({
    name, values: option ? option.values.join(', ') : '', default: option?.default || '', isNew: !option,
  })

  const saveOption = async () => {
    const { body, error } = optionChange(model, optionForm)
    if (error) {
      onSaved(error)
      return
    }
    const result = await updateModelLifecycle(model.productId, body)
    onSaved(result.error, `${model.name || model.productId}: option ${optionForm.name.trim()} saved`)
    if (!result.error) setOptionForm(null)
  }

  const saveLifecycle = async () => {
    if (lifecycle === 'withdrawn' && !window.confirm(`Withdraw ${model.name || model.productId}? No new machine of this model can be provisioned.`)) return
    const { error } = await updateModelLifecycle(model.productId, { lifecycle })
    onSaved(error, `${model.name || model.productId}: ${lifecycleLabel(lifecycle)}`)
  }

  const savePreset = async () => {
    const { body, error } = presetChange(model, form)
    if (error) {
      onSaved(error)
      return
    }
    const result = await createPresetVersion(model.productId, body)
    onSaved(result.error, `${model.name || model.productId}: preset version ${result.data?.presetVersion?.presetVersion || ''} saved`)
  }

  const field = (key, label, width = 110) => (
    <TextField size="small" label={label} value={form[key]} sx={{ width }}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  )

  return (
    <TableRow>
      <TableCell>
        <Typography variant="body2">{model.name || model.productId}</Typography>
        <Typography variant="caption" color="text.secondary">{model.productId} · preset v{model.presetVersion || 1}</Typography>
      </TableCell>
      <TableCell>
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField select size="small" value={lifecycle} onChange={(e) => setLifecycle(e.target.value)} sx={{ minWidth: 160 }}>
            {LIFECYCLES.map((entry) => <MenuItem key={entry.value} value={entry.value}>{entry.label}</MenuItem>)}
          </TextField>
          <Button size="small" disabled={lifecycle === (model.lifecycle || 'released')} onClick={saveLifecycle}>Save</Button>
        </Stack>
      </TableCell>
      <TableCell>
        {options.length === 0 && !optionForm && '—'}
        {options.map(([name, option]) => (
          <Chip key={name} size="small" sx={{ mr: 0.5, mb: 0.5 }} onClick={() => editOption(name, option)}
            data-testid={`model-option-${model.productId}-${name}`}
            label={`${name === 'dropDeck' ? 'Dropping deck' : name}: ${option.values.join(' / ')} (default ${option.default})`} />
        ))}
        {!optionForm && <Button size="small" onClick={() => editOption()}>Add option</Button>}
        {optionForm && (
          <Stack spacing={1} sx={{ mt: 1 }} data-testid={`model-option-form-${model.productId}`}>
            <TextField size="small" label="Option" value={optionForm.name} disabled={!optionForm.isNew}
              onChange={(e) => setOptionForm({ ...optionForm, name: e.target.value })} />
            <TextField size="small" label="Values (comma separated)" value={optionForm.values}
              onChange={(e) => setOptionForm({ ...optionForm, values: e.target.value })} />
            <TextField size="small" label="Default" value={optionForm.default}
              onChange={(e) => setOptionForm({ ...optionForm, default: e.target.value })} />
            <Stack direction="row" spacing={1}>
              <Button size="small" variant="outlined" onClick={saveOption}>Save option</Button>
              <Button size="small" onClick={() => setOptionForm(null)}>Cancel</Button>
            </Stack>
            <Typography variant="caption" color="text.secondary">Machines already built keep the options they were built with.</Typography>
          </Stack>
        )}
      </TableCell>
      <TableCell>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {field('maxSpeedMps', 'Top m/s', 90)}
          {field('minHeightM', 'Min height m', 110)}
          {field('maxHeightM', 'Max height m', 110)}
          {field('maxWeightKg', 'Max kg', 90)}
          {field('minAge', 'Min age', 80)}
          <Button size="small" variant="outlined" onClick={savePreset}>New preset version</Button>
        </Stack>
      </TableCell>
    </TableRow>
  )
}

const ruleFormOf = (rule) => ({
  name: rule.name || '', threshold: rule.threshold == null ? '' : String(rule.threshold),
  severity: rule.severity || 'warning', enabled: rule.enabled !== false,
})

/** G-220 / SVC-011: one alert rule, editable in place. The metric cannot change. */
function AlertRuleRow({ rule, onSaved }) {
  const [form, setForm] = useState(null)

  const save = async (changes) => {
    const { body, error } = alertRuleChange(rule, changes)
    if (error) {
      onSaved(error)
      return
    }
    const result = await updateAlertRule(rule.ruleId, body)
    onSaved(result.error, `Alert rule ${changes.name.trim()} saved`)
    if (!result.error) setForm(null)
  }

  if (!form) {
    return (
      <TableRow data-testid={`alert-rule-${rule.ruleId}`}>
        <TableCell>{rule.name}</TableCell>
        <TableCell>{rule.metric}</TableCell>
        <TableCell>{rule.threshold == null ? '—' : String(rule.threshold)}</TableCell>
        <TableCell>{rule.severity}</TableCell>
        <TableCell>
          <Switch size="small" checked={rule.enabled !== false} inputProps={{ 'aria-label': `${rule.name} enabled` }}
            onChange={(e) => save({ ...ruleFormOf(rule), enabled: e.target.checked })} />
        </TableCell>
        <TableCell><Button size="small" onClick={() => setForm(ruleFormOf(rule))}>Edit</Button></TableCell>
      </TableRow>
    )
  }
  return (
    <TableRow data-testid={`alert-rule-${rule.ruleId}`}>
      <TableCell><TextField size="small" label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></TableCell>
      <TableCell>{rule.metric}</TableCell>
      <TableCell><TextField size="small" label="Threshold" value={form.threshold} sx={{ width: 110 }} onChange={(e) => setForm({ ...form, threshold: e.target.value })} /></TableCell>
      <TableCell>
        <TextField select size="small" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} sx={{ width: 120 }}>
          {['info', 'warning', 'critical'].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
        </TextField>
      </TableCell>
      <TableCell><Switch size="small" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /></TableCell>
      <TableCell>
        <Button size="small" variant="outlined" onClick={() => save(form)}>Save</Button>
        <Button size="small" onClick={() => setForm(null)}>Cancel</Button>
      </TableCell>
    </TableRow>
  )
}

/**
 * G-220 / FR-SW-SVC-017, SVC-011: a Fleet Administrator's treadmill models (lifecycle, top speed,
 * eligibility limits, through a new preset version) and alert rules.
 */
export default function FleetSettingsPanel() {
  const [models, setModels] = useState([])
  const [rules, setRules] = useState([])
  const [message, setMessage] = useState(null)
  const [ruleForm, setRuleForm] = useState({ name: '', metric: '', threshold: '', severity: 'warning', enabled: true })

  const load = useCallback(async () => {
    const [m, r] = await Promise.all([listCatalogModels(), listAlertRules()])
    setModels(m.data?.products || [])
    setRules(r.data?.rules || [])
    if (m.error || r.error) setMessage({ severity: 'error', text: m.error || r.error })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const saved = async (error, done) => {
    setMessage(error ? { severity: 'error', text: error } : { severity: 'success', text: done })
    if (!error) await load()
  }

  const addRule = async () => {
    const threshold = ruleForm.threshold === '' ? undefined
      : (Number.isFinite(Number(ruleForm.threshold)) ? Number(ruleForm.threshold) : ruleForm.threshold)
    const { error } = await createAlertRule({
      name: ruleForm.name.trim(),
      metric: ruleForm.metric.trim(),
      ...(threshold !== undefined ? { threshold } : {}),
      severity: ruleForm.severity,
      enabled: ruleForm.enabled,
    })
    await saved(error, `Alert rule ${ruleForm.name.trim()} created`)
    if (!error) setRuleForm({ name: '', metric: '', threshold: '', severity: 'warning', enabled: true })
  }

  return (
    <Paper sx={{ p: 2 }} data-testid="fleet-settings">
      <Stack spacing={2}>
        <Typography variant="h6">Treadmill models</Typography>
        {message && <Alert severity={message.severity} onClose={() => setMessage(null)}>{message.text}</Alert>}
        <Typography variant="body2" color="text.secondary">
          A withdrawn model cannot be provisioned. A change to top speed or limits makes a new preset version;
          machines already built keep the version they were built with.
        </Typography>
        <Table size="small" data-testid="fleet-models-table">
          <TableHead>
            <TableRow>
              <TableCell>Model</TableCell>
              <TableCell>Lifecycle</TableCell>
              <TableCell>Options</TableCell>
              <TableCell>Top speed and Player limits</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {models.map((model) => <ModelRow key={`${model.productId}-${model.presetVersion}-${model.lifecycle}`} model={model} onSaved={saved} />)}
          </TableBody>
        </Table>

        <Typography variant="h6" sx={{ pt: 2 }}>Alert rules</Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
          <TextField size="small" label="Name" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} />
          <TextField size="small" label="Metric" value={ruleForm.metric} onChange={(e) => setRuleForm({ ...ruleForm, metric: e.target.value })} />
          <TextField size="small" label="Threshold" value={ruleForm.threshold} onChange={(e) => setRuleForm({ ...ruleForm, threshold: e.target.value })} sx={{ width: 120 }} />
          <TextField select size="small" label="Severity" value={ruleForm.severity} onChange={(e) => setRuleForm({ ...ruleForm, severity: e.target.value })} sx={{ width: 140 }}>
            {['info', 'warning', 'critical'].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
          </TextField>
          <Stack direction="row" alignItems="center">
            <Switch checked={ruleForm.enabled} onChange={(e) => setRuleForm({ ...ruleForm, enabled: e.target.checked })} />
            <Typography variant="body2">Enabled</Typography>
          </Stack>
          <Button variant="contained" disabled={!ruleForm.name.trim() || !ruleForm.metric.trim()} onClick={addRule}>Add rule</Button>
        </Stack>
        <Table size="small" data-testid="alert-rules-table">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell><TableCell>Metric</TableCell><TableCell>Threshold</TableCell>
              <TableCell>Severity</TableCell><TableCell>Enabled</TableCell><TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {rules.length === 0 && <TableRow><TableCell colSpan={6}>No alert rules.</TableCell></TableRow>}
            {rules.map((rule) => <AlertRuleRow key={`${rule.ruleId}-${rule.updatedAt || ''}-${rule.enabled}`} rule={rule} onSaved={saved} />)}
          </TableBody>
        </Table>
      </Stack>
    </Paper>
  )
}
