import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Switch, Typography,
} from '@mui/material'
import { getPublicEnrollment, setPublicEnrollment } from '../../../api/cloud'

/** Whether a new Player can create an account. It covers every Bandit venue, so it asks before it changes. */
export default function PublicEnrollment() {
  const [open, setOpen] = useState(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    const result = await getPublicEnrollment()
    if (typeof result.data?.publicEnrollment === 'boolean') setOpen(result.data.publicEnrollment)
    else setError('The setting could not be read.')
  }, [])
  useEffect(() => { load() }, [load])

  const change = async () => {
    setBusy(true)
    const result = await setPublicEnrollment(!open)
    setBusy(false)
    setAsking(false)
    if (result.error) setError(result.error)
    else {
      setError('')
      setOpen(result.data?.publicEnrollment === true)
    }
  }

  return (
    <Box component="section" aria-label="New player accounts" sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
      <FormControlLabel
        control={(
          <Switch checked={open === true} disabled={open === null || busy} onChange={() => setAsking(true)} inputProps={{ 'data-testid': 'public-enrollment' }} />
        )}
        label="New players can create an account"
      />
      <Typography variant="body2" color="text.secondary">This covers every Bandit customer and venue.</Typography>
      {error ? (
        <Alert severity="error" sx={{ mt: 1 }} action={open === null ? <Button color="inherit" size="small" onClick={load}>Try again</Button> : null}>{error}</Alert>
      ) : null}
      {asking ? (
        <Dialog open onClose={busy ? undefined : () => setAsking(false)} maxWidth="xs" fullWidth data-testid="public-enrollment-dialog">
          <DialogTitle>{open ? 'Stop new player accounts?' : 'Allow new player accounts?'}</DialogTitle>
          <DialogContent>
            <Typography>
              {open
                ? 'Nobody new can create a Player account, at any Bandit venue. Players who have an account keep it.'
                : 'Anyone can create a Player account, for every Bandit venue.'}
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setAsking(false)} disabled={busy}>Cancel</Button>
            <Button variant="contained" color={open ? 'error' : 'primary'} disabled={busy} onClick={change} data-testid="public-enrollment-confirm">
              {open ? 'Stop new accounts' : 'Allow new accounts'}
            </Button>
          </DialogActions>
        </Dialog>
      ) : null}
    </Box>
  )
}
