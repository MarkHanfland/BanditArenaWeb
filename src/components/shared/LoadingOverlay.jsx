import React from 'react'
import { Backdrop, CircularProgress, Stack, Typography } from '@mui/material'

/**
 * Full-window wait used while a console page is loading and while a longer action runs.
 * The label says what is in progress. A closed overlay leaves the page clickable.
 */
export default function LoadingOverlay({ open, message = 'Loading…' }) {
  if (!open) return null
  return (
    <Backdrop
      open
      data-testid="console-loading-overlay"
      sx={{
        zIndex: (theme) => theme.zIndex.modal + 2,
        color: '#fff',
      }}
    >
      <Stack spacing={2} alignItems="center" role="status" aria-live="polite" aria-busy="true">
        <CircularProgress color="inherit" aria-label={message} />
        <Typography>{message}</Typography>
      </Stack>
    </Backdrop>
  )
}
