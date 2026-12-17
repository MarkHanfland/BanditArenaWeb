import React, { useState } from 'react'
import { Box, Button, FormControlLabel, InputAdornment, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material'
import { NUMBER_FIELDS } from './venueSettingsForm'

const MPH_PER_MPS = 2.23694

/** One section of Venue Settings, with its own Save. */
export function Section({ title, intro = '', children, save = null }) {
  return (
    <Box component="section" aria-label={title} sx={{ maxWidth: 560 }}>
      <Typography variant="h6" component="h2" sx={{ mb: intro ? 0.25 : 1.5 }}>{title}</Typography>
      {intro ? <Typography color="text.secondary" sx={{ mb: 2 }}>{intro}</Typography> : null}
      <Stack spacing={2}>
        {children}
        {save ? (
          <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap" sx={{ pt: 1 }}>
            <Button
              variant="contained"
              onClick={save.onSave}
              disabled={save.busy || !save.dirty || save.blocked}
              data-testid="venue-configuration-save"
              sx={{ minHeight: 44, px: 3 }}
            >
              {save.busy ? 'Saving…' : 'Save'}
            </Button>
            {save.dirty || save.blocked ? (
              <>
                <Button onClick={save.onDiscard} disabled={save.busy} data-testid="venue-configuration-discard" sx={{ minHeight: 44 }}>
                  Discard changes
                </Button>
                <Typography variant="body2" color="warning.main" data-testid="venue-configuration-unsaved">Not saved yet</Typography>
              </>
            ) : null}
          </Stack>
        ) : null}
      </Stack>
    </Box>
  )
}

export function Choice({ label, options, value, onChange, testId, disabled, helperText = '' }) {
  const picked = options.find((option) => option.value === value)
  return (
    <TextField
      select
      fullWidth
      label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      helperText={helperText || picked?.description || ''}
      inputProps={{ 'data-testid': testId }}
    >
      {options.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
    </TextField>
  )
}

/** A whole number with its unit inside the box and its limits under it. */
export function NumberInput({ name, label, value, onChange, error = '', help = '', max, testId, disabled, placeholder }) {
  const { min, max: limit, unit } = NUMBER_FIELDS[name]
  const range = `${min} to ${max || limit} ${unit}.`
  return (
    <TextField
      fullWidth
      label={label}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      error={Boolean(error)}
      helperText={error || [range, help].filter(Boolean).join(' ')}
      InputLabelProps={placeholder ? { shrink: true } : undefined}
      InputProps={{ endAdornment: <InputAdornment position="end">{unit}</InputAdornment> }}
      inputProps={{ inputMode: 'numeric', 'data-testid': testId }}
    />
  )
}

export function HoursInput({ label, value, onChange, error, help, testId, disabled }) {
  return (
    <TextField
      fullWidth
      label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      error={Boolean(error)}
      helperText={error || `1 to 168 hours. ${help}`}
      InputProps={{ endAdornment: <InputAdornment position="end">hours</InputAdornment> }}
      inputProps={{ inputMode: 'numeric', 'data-testid': testId }}
    />
  )
}

export function MoneyInput({ label, value, onChange, error = '', help, testId, disabled }) {
  return (
    <TextField
      fullWidth
      label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value.replace(/[$,\s]/g, ''))}
      onBlur={() => {
        if (/^\d+(\.\d{1,2})?$/.test(value)) onChange(Number(value).toFixed(2))
      }}
      error={Boolean(error)}
      helperText={error || help}
      InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
      inputProps={{ inputMode: 'decimal', 'data-testid': testId }}
    />
  )
}

export function OnOff({ label, checked, onChange, help, testId, disabled }) {
  return (
    <Box>
      <FormControlLabel
        control={(
          <Switch
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
            inputProps={{ 'data-testid': testId }}
          />
        )}
        label={label}
      />
      <Typography variant="body2" color="text.secondary">{help}</Typography>
    </Box>
  )
}

/** The limit is stored in metres per second. Either box can be typed in, and the other follows. */
export function SpeedInput({ value, onChange, error = '', disabled }) {
  const [mph, setMph] = useState(null)
  const metres = Number(value)
  const followed = String(value).trim() === '' || !Number.isFinite(metres) ? '' : (metres * MPH_PER_MPS).toFixed(1)
  return (
    <Box>
      <Stack direction="row" spacing={1.5}>
        <TextField
          fullWidth
          label="Maximum speed"
          value={mph ?? followed}
          disabled={disabled}
          error={Boolean(error)}
          onChange={(event) => {
            const text = event.target.value.trim()
            setMph(text)
            const typed = Number(text)
            onChange(text === '' || !Number.isFinite(typed) ? text : String(Math.round((typed / MPH_PER_MPS) * 100) / 100))
          }}
          onBlur={() => setMph(null)}
          InputLabelProps={{ shrink: true }}
          InputProps={{ endAdornment: <InputAdornment position="end">mph</InputAdornment> }}
          inputProps={{ inputMode: 'decimal', 'data-testid': 'venue-configuration-max-speed-mph' }}
        />
        <TextField
          fullWidth
          label="The same in m/s"
          value={value}
          disabled={disabled}
          error={Boolean(error)}
          onChange={(event) => onChange(event.target.value.trim())}
          InputLabelProps={{ shrink: true }}
          InputProps={{ endAdornment: <InputAdornment position="end">m/s</InputAdornment> }}
          inputProps={{ inputMode: 'decimal', 'data-testid': 'venue-configuration-max-speed' }}
        />
      </Stack>
      <Typography variant="caption" color={error ? 'error' : 'text.secondary'} data-testid="venue-configuration-speed-help" sx={{ display: 'block', mt: 0.5, mx: 1.75 }}>
        {error || '1.1 mph (0.5 m/s) or more, up to what the slowest machine here can run. Blank means no venue limit.'}
      </Typography>
    </Box>
  )
}
