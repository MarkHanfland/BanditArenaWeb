import React, { useEffect, useMemo, useState } from 'react'
import {
  Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, TextField, Typography,
} from '@mui/material'
import { erasePlayerData, exportPlayerData, listUsers } from '../../../api/cloud'
import { playerDisplayName } from '../../../session/playerSelectUtils'

function saveFile(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

/** A Player's request for a copy of their records, or to have their details erased. */
export default function PrivacyTab() {
  const [players, setPlayers] = useState([])
  const [player, setPlayer] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')

  useEffect(() => {
    listUsers().then((res) => {
      if (res.error) setMessage({ severity: 'error', text: res.error })
      else setPlayers((res.data?.users || []).filter((user) => !user.erased))
    })
  }, [])

  const name = useMemo(() => (player ? playerDisplayName(player) : ''), [player])

  const onExport = async () => {
    setBusy(true)
    setMessage(null)
    const res = await exportPlayerData(player.userId)
    setBusy(false)
    if (res.error) {
      setMessage({ severity: 'error', text: res.error })
      return
    }
    saveFile(`player-records-${player.userId}.json`, res.data?.payload || {})
    setMessage({ severity: 'success', text: `The records of ${name} were downloaded. Send the file to the Player, then delete your copy.` })
  }

  const onErase = async () => {
    setBusy(true)
    setMessage(null)
    const res = await erasePlayerData(player.userId)
    setBusy(false)
    setConfirming(false)
    if (res.error) {
      setMessage({ severity: 'error', text: res.error })
      return
    }
    const held = res.data?.deferred
    setMessage(held
      ? {
        severity: 'warning',
        text: `The personal details of ${name} were erased. ${held.sessionIds?.length || 0} session records are under legal hold and were kept. Erase again after the hold is released.`,
      }
      : { severity: 'success', text: `The personal details of ${name} were erased.` })
    setPlayers((rows) => rows.filter((row) => row.userId !== player.userId))
    setPlayer(null)
  }

  return (
    <Stack spacing={2} sx={{ maxWidth: 560 }} data-testid="audit-privacy">
      <Typography color="text.secondary">Choose the Player who asked. Both actions are recorded in Activity.</Typography>
      {message ? <Alert severity={message.severity} onClose={() => setMessage(null)} data-testid="privacy-message">{message.text}</Alert> : null}
      <Autocomplete
        options={players}
        value={player}
        onChange={(_event, next) => setPlayer(next)}
        getOptionLabel={(row) => [playerDisplayName(row), row.email].filter(Boolean).join(' · ')}
        getOptionKey={(row) => row.userId}
        isOptionEqualToValue={(a, b) => a.userId === b.userId}
        renderInput={(params) => (
          <TextField {...params} label="Player" inputProps={{ ...params.inputProps, 'data-testid': 'privacy-player' }} />
        )}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <Button variant="contained" disabled={!player || busy} onClick={onExport} data-testid="privacy-export" sx={{ minHeight: 44 }}>
          Download their records
        </Button>
        <Button
          color="error" variant="outlined" disabled={!player || busy} sx={{ minHeight: 44 }} data-testid="privacy-erase"
          onClick={() => { setTyped(''); setConfirming(true) }}
        >
          Erase their details
        </Button>
      </Stack>
      <Dialog open={confirming} onClose={() => setConfirming(false)} fullWidth maxWidth="xs">
        <DialogTitle>Erase the details of {name}?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Their name, email, phone, emergency contact and safety profile are removed. This cannot be undone.
            Session records stay, without a name.
          </DialogContentText>
          <TextField
            autoFocus fullWidth label="Type ERASE to confirm" value={typed} onChange={(e) => setTyped(e.target.value)}
            inputProps={{ 'data-testid': 'privacy-erase-typed', autoComplete: 'off' }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={busy || typed.trim().toUpperCase() !== 'ERASE'} onClick={onErase} data-testid="privacy-erase-confirm">
            Erase
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
