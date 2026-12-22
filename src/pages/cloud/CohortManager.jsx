import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, MenuItem, Stack, TextField, Typography,
} from '@mui/material'
import LoadingOverlay from '../../components/shared/LoadingOverlay'
import {
  createCohort, createCohortBlock, getVenue, listCohortCandidates, listCohorts, listVenueMediaLibrary, setCohortTrainees,
} from '../../api/cloud'
import { blockSummary, seatPlan } from './cohortRoster'

const NEW = 'new'
const same = (a, b) => a.length === b.length && a.every((id) => b.includes(id))

export function RosterEditor({ players, chosen, onChange }) {
  const [query, setQuery] = useState('')
  const shown = players.filter((player) => player.name.toLowerCase().includes(query.trim().toLowerCase()))
  const toggle = (userId) => onChange(chosen.includes(userId) ? chosen.filter((id) => id !== userId) : [...chosen, userId])
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{`Trainees (${chosen.length})`}</Typography>
      {players.length > 8 ? (
        <TextField size="small" label="Find a Player" value={query} onChange={(event) => setQuery(event.target.value)} />
      ) : null}
      <Stack data-testid="cohort-players" sx={{ maxHeight: 220, overflowY: 'auto' }}>
        {shown.map((player) => (
          <FormControlLabel
            key={player.userId}
            control={<Checkbox checked={chosen.includes(player.userId)} onChange={() => toggle(player.userId)} />}
            label={player.active ? player.name : `${player.name} (enrollment not active)`}
          />
        ))}
        {!shown.length ? (
          <Typography variant="body2" color="text.secondary">
            {players.length ? 'No Player has that name.' : 'No Players are enrolled at this venue yet.'}
          </Typography>
        ) : null}
      </Stack>
    </Stack>
  )
}

function ClassBooking({ cohortId, trainees, machines, titles, onBooked }) {
  const [form, setForm] = useState({ date: '', time: '', minutes: 30, weeks: 1, mediaId: '' })
  const [busy, setBusy] = useState(false)
  const [outcome, setOutcome] = useState(null)
  const set = (patch) => { setOutcome(null); setForm((current) => ({ ...current, ...patch })) }
  const plan = seatPlan(trainees, machines, form)

  const book = async () => {
    setBusy(true)
    const result = await createCohortBlock(cohortId, {
      startTime: `${form.date}T${form.time}`,
      durationMinutes: Number(form.minutes),
      repeat: { count: Number(form.weeks), everyDays: 7 },
      seats: plan.seats,
    })
    setBusy(false)
    setOutcome(blockSummary(result, (userId) => trainees.find((player) => player.userId === userId)?.name || 'A trainee'))
    if (result.data) onBooked()
  }

  return (
    <Stack spacing={1.5} data-testid="cohort-booking">
      <LoadingOverlay open={busy} message="Booking the class…" />
      <Typography variant="subtitle2">Book a class</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField size="small" type="date" label="First day" value={form.date} onChange={(event) => set({ date: event.target.value })} InputLabelProps={{ shrink: true }} fullWidth />
        <TextField size="small" type="time" label="Start (venue time)" value={form.time} onChange={(event) => set({ time: event.target.value })} InputLabelProps={{ shrink: true }} fullWidth />
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField size="small" type="number" label="Minutes" value={form.minutes} onChange={(event) => set({ minutes: event.target.value })} inputProps={{ min: 5, max: 240 }} fullWidth />
        <TextField size="small" type="number" label="Weeks" value={form.weeks} onChange={(event) => set({ weeks: event.target.value })} inputProps={{ min: 1, max: 26 }} fullWidth />
      </Stack>
      <TextField select size="small" label="Title" value={form.mediaId} onChange={(event) => set({ mediaId: event.target.value })}>
        <MenuItem value="">Choose later</MenuItem>
        {titles.map((title) => <MenuItem key={title.mediaId} value={title.mediaId}>{title.name || title.title || title.mediaId}</MenuItem>)}
      </TextField>
      <Typography variant="body2" color="text.secondary">{plan.note}</Typography>
      {outcome ? <Alert severity={outcome.severity} data-testid="cohort-booking-result">{outcome.text}</Alert> : null}
      <Button variant="outlined" disabled={busy || !plan.ready} onClick={book} sx={{ alignSelf: 'flex-start' }}>Book class</Button>
    </Stack>
  )
}

/** FR-SW-SVC-035: who is in a cohort, and when the class runs. */
export default function CohortManager({ venueId, initialId = '', onClose, onChanged }) {
  const [cohorts, setCohorts] = useState(null)
  const [cohortId, setCohortId] = useState(initialId)
  const [name, setName] = useState('')
  const [players, setPlayers] = useState([])
  const [chosen, setChosen] = useState([])
  const [machines, setMachines] = useState([])
  const [titles, setTitles] = useState([])
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  const readCohorts = useCallback(async (open) => {
    const result = await listCohorts()
    if (result.error) {
      setError(result.error)
      setCohorts([])
      return
    }
    const here = (result.data?.cohorts || []).filter((cohort) => cohort.venueId === venueId && cohort.status !== 'archived')
    setCohorts(here)
    setCohortId((current) => open || (here.some((cohort) => cohort.cohortId === current) ? current : here[0]?.cohortId || NEW))
  }, [venueId])

  useEffect(() => {
    readCohorts()
    getVenue(venueId).then((result) => setMachines(result.data?.venue?.machines || []))
    listVenueMediaLibrary(venueId).then((result) => setTitles((result.data?.titles || result.data?.media || []).filter((title) => title.enabled !== false)))
  }, [readCohorts, venueId])

  const isNew = cohortId === NEW
  useEffect(() => {
    if (!cohortId || isNew) return undefined
    let cancelled = false
    setPlayers([])
    setChosen([])
    setBusy('Loading the roster…')
    listCohortCandidates(cohortId).then((result) => {
      if (cancelled) return
      setBusy('')
      setError(result.error || '')
      const listed = result.data?.players || []
      setPlayers(listed)
      setChosen(listed.filter((player) => player.onRoster).map((player) => player.userId))
    })
    return () => { cancelled = true }
  }, [cohortId, isNew])

  const onRoster = useMemo(() => players.filter((player) => player.onRoster), [players])
  const changed = !isNew && !same(chosen, onRoster.map((player) => player.userId))

  const add = async () => {
    setBusy('Creating the cohort…')
    const result = await createCohort({ name: name.trim(), venueId })
    setBusy('')
    setError(result.error || '')
    if (result.error) return
    setName('')
    setNote('Cohort created. Choose its trainees.')
    await readCohorts(result.data.cohort.cohortId)
    onChanged()
  }

  const save = async () => {
    setBusy('Saving the roster…')
    const result = await setCohortTrainees(cohortId, chosen)
    setBusy('')
    setError(result.error || '')
    if (result.error) return
    setPlayers((list) => list.map((player) => ({ ...player, onRoster: chosen.includes(player.userId) })))
    setNote('Roster saved. Classes already booked stay as they are.')
    onChanged()
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Cohorts</DialogTitle>
      <DialogContent data-testid="cohort-manager">
        <LoadingOverlay open={Boolean(busy) || cohorts === null} message={busy || 'Loading cohorts…'} />
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {note ? <Alert severity="success" data-testid="cohort-note">{note}</Alert> : null}
          <TextField
            select
            label="Cohort"
            value={cohorts ? cohortId : ''}
            disabled={changed}
            helperText={changed ? 'Save or undo the roster first.' : ''}
            onChange={(event) => { setNote(''); setCohortId(event.target.value) }}
          >
            {(cohorts || []).map((cohort) => <MenuItem key={cohort.cohortId} value={cohort.cohortId}>{cohort.name}</MenuItem>)}
            <MenuItem value={NEW}>New cohort…</MenuItem>
          </TextField>
          {isNew ? (
            <TextField label="Cohort name" value={name} onChange={(event) => setName(event.target.value)} inputProps={{ 'data-testid': 'training-new-cohort-name', maxLength: 80 }} />
          ) : (
            <>
              <RosterEditor players={players} chosen={chosen} onChange={(next) => { setNote(''); setChosen(next) }} />
              <Stack direction="row" spacing={1}>
                <Button variant="contained" disabled={!changed || Boolean(busy)} onClick={save}>Save roster</Button>
                {changed ? <Button onClick={() => setChosen(onRoster.map((player) => player.userId))}>Undo</Button> : null}
              </Stack>
              {onRoster.length && !changed ? (
                <>
                  <Divider />
                  <ClassBooking key={cohortId} cohortId={cohortId} trainees={onRoster} machines={machines} titles={titles} onBooked={onChanged} />
                </>
              ) : null}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        {isNew ? <Button variant="contained" disabled={!name.trim() || Boolean(busy)} onClick={add}>Create</Button> : null}
      </DialogActions>
    </Dialog>
  )
}
