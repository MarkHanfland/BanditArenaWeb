import React, { useState } from 'react'
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material'
import DarkDateField from '../../../components/shared/DarkDateField'
import { TimeZoneField } from '../accounts/fields'
import { Section } from './parts'
import { DAYS, closesNextDay, holidayText } from './venueSettingsForm'

const HALF_HOURS = Array.from({ length: 48 }, (_, index) => (
  `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 === 0 ? '00' : '30'}`
))
const MIDNIGHT = '24:00'

function formatHour12(value) {
  if (value === MIDNIGHT) return '12:00 AM'
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return value || ''
  const hour = Number(match[1])
  return `${hour % 12 || 12}:${match[2]} ${hour >= 12 ? 'PM' : 'AM'}`
}

/** Midnight opens a day as 00:00 and closes it as 24:00, so each list offers it once. */
function timeChoices(current, closing) {
  const values = closing ? [...HALF_HOURS.slice(1), MIDNIGHT] : HALF_HOURS
  return current && !values.includes(current) ? [current, ...values] : values
}

function TimeSelect({ label, day, value, closing = false, disabled, onChange, testId }) {
  return (
    <TextField
      select
      size="small"
      label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      SelectProps={{ SelectDisplayProps: { 'aria-label': `${day} ${label.toLowerCase()}` } }}
      inputProps={{ 'data-testid': testId }}
      sx={{ flex: '1 1 138px', minWidth: 138 }}
    >
      {timeChoices(value, closing).map((time) => <MenuItem key={time} value={time}>{formatHour12(time)}</MenuItem>)}
    </TextField>
  )
}

export default function HoursSection({ form, set, problems, save, canEdit }) {
  const [holiday, setHoliday] = useState('')
  const setDay = (day, change) => set({ week: { ...form.week, [day]: { ...form.week[day], ...change } } })
  const monday = form.week.monday
  const allAlike = DAYS.every(([day]) => JSON.stringify(form.week[day]) === JSON.stringify(monday))

  return (
    <Section title="Hours" intro="Players can book only inside these hours." save={save}>
      <Box data-testid="venue-hours">
        {DAYS.map(([day, label]) => {
          const value = form.week[day]
          return (
            <Box key={day} role="group" aria-label={label} sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}>
              <Stack direction="row" alignItems="center" useFlexGap flexWrap="wrap" spacing={1}>
                <Typography sx={{ width: { xs: 'auto', sm: 100 }, flexGrow: { xs: 1, sm: 0 }, fontWeight: 600 }}>{label}</Typography>
                <FormControlLabel
                  sx={{ order: { xs: 0, sm: 3 }, mr: 0 }}
                  control={(
                    <Checkbox
                      disabled={!canEdit}
                      checked={value.closed}
                      onChange={(event) => setDay(day, { closed: event.target.checked })}
                      inputProps={{ 'data-testid': `hours-closed-${day}`, 'aria-label': `${label} closed` }}
                    />
                  )}
                  label="Closed"
                />
                {value.closed ? null : (
                  <Stack direction="row" spacing={1} sx={{ flexBasis: { xs: '100%', sm: 'auto' }, pt: { xs: 0.5, sm: 0 } }}>
                    <TimeSelect label="Opens" day={label} value={value.open} disabled={!canEdit} testId={`hours-open-${day}`} onChange={(open) => setDay(day, { open })} />
                    <TimeSelect label="Closes" day={label} closing value={value.close} disabled={!canEdit} testId={`hours-close-${day}`} onChange={(close) => setDay(day, { close })} />
                  </Stack>
                )}
              </Stack>
              {closesNextDay(value) ? (
                <Typography variant="body2" color="text.secondary" data-testid={`hours-next-day-${day}`}>
                  Closes at {formatHour12(value.close)} the next day.
                </Typography>
              ) : null}
            </Box>
          )
        })}
        {canEdit && !allAlike ? (
          <Button
            size="small"
            onClick={() => set({ week: Object.fromEntries(DAYS.map(([day]) => [day, { ...monday }])) })}
            data-testid="hours-copy"
            sx={{ mt: 1, minHeight: 44 }}
          >
            Use Monday&apos;s hours every day
          </Button>
        ) : null}
      </Box>
      {problems.week ? <Alert severity="error" data-testid="hours-problem">{problems.week}</Alert> : null}
      {canEdit
        ? <TimeZoneField value={form.timezone} onChange={(timezone) => set({ timezone })} testId="hours-timezone" />
        : <TextField label="Time zone" value={form.timezone.replaceAll('_', ' ')} disabled />}
      {problems.timezone ? <Typography variant="body2" color="error">{problems.timezone}</Typography> : null}

      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>Days closed for a holiday</Typography>
      {form.holidays.length ? (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {form.holidays.map((date) => (
            <Stack key={date} component="li" direction="row" spacing={1} alignItems="center" justifyContent="space-between">
              <Typography data-testid={`holiday-${date}`}>{holidayText(date)}</Typography>
              {canEdit ? (
                <Button
                  size="small"
                  aria-label={`Remove ${holidayText(date)}`}
                  onClick={() => set({ holidays: form.holidays.filter((item) => item !== date) })}
                  sx={{ minHeight: 44 }}
                >
                  Remove
                </Button>
              ) : null}
            </Stack>
          ))}
        </Box>
      ) : <Typography color="text.secondary">No holidays yet.</Typography>}
      {canEdit ? (
        <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
          <DarkDateField label="Date" testId="hours-holiday" value={holiday} onChange={(event) => setHoliday(event.target.value)} />
          <Button
            variant="outlined"
            disabled={!/^\d{4}-\d{2}-\d{2}$/.test(holiday) || form.holidays.includes(holiday)}
            data-testid="hours-add-holiday"
            onClick={() => {
              set({ holidays: [...form.holidays, holiday].sort() })
              setHoliday('')
            }}
            sx={{ minHeight: 44 }}
          >
            Add holiday
          </Button>
        </Stack>
      ) : null}
    </Section>
  )
}
