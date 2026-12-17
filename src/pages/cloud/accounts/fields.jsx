import React, { useMemo } from 'react'
import { Autocomplete, MenuItem, TextField } from '@mui/material'
import { isOpen } from './accountsDirectory'

function timeZones() {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu', 'Europe/London', 'UTC']
  }
}

export function TimeZoneField({ value, onChange, testId, disabled = false }) {
  const options = useMemo(() => {
    const zones = timeZones()
    return value && !zones.includes(value) ? [value, ...zones] : zones
  }, [value])
  return (
    <Autocomplete
      options={options}
      value={value || null}
      disabled={disabled}
      onChange={(_event, next) => onChange(next || '')}
      getOptionLabel={(zone) => zone.replaceAll('_', ' ')}
      renderInput={(params) => (
        <TextField {...params} label="Time zone" inputProps={{ ...params.inputProps, 'data-testid': testId }} />
      )}
    />
  )
}

/** The customer is never filled in by itself. An empty box says that nobody was chosen. */
export function CustomerField({ customers, value, onChange, label = 'Customer', required = false, helperText = '', testId, disabled = false }) {
  const options = customers.filter((customer) => isOpen(customer) || customer.customerId === value)
  return (
    <Autocomplete
      options={options}
      value={options.find((customer) => customer.customerId === value) || null}
      disabled={disabled}
      onChange={(_event, next) => onChange(next?.customerId || '')}
      getOptionLabel={(customer) => `${customer.name || customer.customerId}${isOpen(customer) ? '' : ' (deactivated)'}`}
      getOptionKey={(customer) => customer.customerId}
      isOptionEqualToValue={(a, b) => a.customerId === b.customerId}
      renderInput={(params) => (
        <TextField {...params} label={label} required={required} helperText={helperText} inputProps={{ ...params.inputProps, 'data-testid': testId }} />
      )}
    />
  )
}

const VENUE_TYPES = [
  { id: 'booking', label: 'Booking (players reserve a time)' },
  { id: 'theme_park', label: 'Theme park' },
  { id: 'training', label: 'Training center' },
  { id: 'home', label: 'Home' },
]

export function VenueTypeField({ value, onChange, testId, disabled = false }) {
  return (
    <TextField select label="Venue type" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} SelectProps={{ 'data-testid': testId }}>
      {VENUE_TYPES.map((type) => <MenuItem key={type.id} value={type.id}>{type.label}</MenuItem>)}
    </TextField>
  )
}
