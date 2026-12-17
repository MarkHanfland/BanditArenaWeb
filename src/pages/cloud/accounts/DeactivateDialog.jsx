import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import { getDeactivationImpact } from '../../../api/cloud'
import { deactivationText } from './accountsDirectory'

const WORD = { customers: 'customer', venues: 'venue' }

/** FR-SW-SVC-003: says what is affected before anything is switched off. */
export default function DeactivateDialog({ target, onClose, onConfirm }) {
  const { kind, id, name, tenant = null } = target
  const [impact, setImpact] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const read = useCallback(async () => {
    setError('')
    const result = await getDeactivationImpact(kind, id, { tenant })
    if (result.error) setError(result.error)
    else setImpact(result.data?.impact || {})
  }, [id, kind, tenant])

  useEffect(() => { read() }, [read])

  const confirm = async () => {
    setBusy(true)
    const failed = await onConfirm(target)
    setBusy(false)
    if (failed) setError(failed)
  }

  const words = impact ? deactivationText(kind, name, impact) : null
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth data-testid="accounts-deactivate-dialog">
      <DialogTitle>Deactivate {name}?</DialogTitle>
      <DialogContent>
        {!words && !error ? <CircularProgress size={24} aria-label="Checking what this affects" /> : null}
        {words ? (
          <>
            <Typography>{words.lead}</Typography>
            <Typography component="ul" sx={{ my: 1, pl: 3 }} data-testid="accounts-impact">
              {words.facts.map((fact) => <li key={fact}>{fact}</li>)}
            </Typography>
            {words.note ? <Typography sx={{ mb: 1 }} data-testid="accounts-impact-note">{words.note}</Typography> : null}
            <Typography color="text.secondary">
              {kind === 'customers' ? 'Its records are kept. Reactivating it opens these venues again.' : 'Its records are kept, and you can reactivate it later.'}
            </Typography>
          </>
        ) : null}
        {error ? (
          <Alert severity="error" sx={{ mt: 1 }} action={impact ? null : <Button color="inherit" size="small" onClick={read}>Try again</Button>}>{error}</Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button color="error" variant="contained" disabled={!words || busy} onClick={confirm} data-testid="accounts-deactivate-confirm">
          Deactivate {WORD[kind]}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
