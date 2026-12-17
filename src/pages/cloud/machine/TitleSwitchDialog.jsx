import React, { useEffect, useState } from 'react'
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton, ListItemText, Stack,
} from '@mui/material'
import { listVenueMediaLibrary } from '../../../api/cloud'

/**
 * Choose another title for a run that is open (FR-SW-UI-022). It opens over the dashboard, so the
 * machines and their Safety Stop are one tap away. The cloud refuses a title that does not fit.
 */
export default function TitleSwitchDialog({ open, venueId, currentMediaId = '', machineName = '', noun = 'Title', onClose, onPick }) {
  const [titles, setTitles] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setTitles(null)
    setError('')
    listVenueMediaLibrary(venueId).then((result) => {
      if (cancelled) return
      if (result.error) setError(result.error)
      const rows = result.data?.titles || result.data?.media || []
      setTitles(rows.filter((item) => item.mediaId && item.enabled !== false && item.testMedia !== true && item.mediaId !== currentMediaId))
    })
    return () => { cancelled = true }
  }, [open, venueId, currentMediaId])

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="title-switch-title" data-testid="title-switch">
      <DialogTitle id="title-switch-title">{`Switch ${noun}${machineName ? ` on ${machineName}` : ''}`}</DialogTitle>
      <DialogContent>
        {error ? <Alert severity="error">{error}</Alert> : null}
        {!titles ? <Stack alignItems="center" sx={{ py: 3 }}><CircularProgress size={28} /></Stack> : null}
        {titles && !titles.length && !error ? <Alert severity="info">This venue has no other title to switch to.</Alert> : null}
        <List disablePadding>
          {(titles || []).map((item) => (
            <ListItemButton
              key={item.mediaId}
              onClick={() => onPick(item)}
              data-testid={`title-switch-${item.mediaId}`}
              sx={{ minHeight: 56, gap: 1.5, borderRadius: 1 }}
            >
              {item.image ? <Box component="img" src={item.image} alt="" sx={{ width: 72, height: 40, objectFit: 'cover', borderRadius: 0.5 }} /> : null}
              <ListItemText primary={item.name || item.title || item.mediaId} />
            </ListItemButton>
          ))}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ minHeight: 44 }}>Cancel</Button>
      </DialogActions>
    </Dialog>
  )
}
