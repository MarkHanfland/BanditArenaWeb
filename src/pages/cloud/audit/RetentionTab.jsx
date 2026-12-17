import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography,
} from '@mui/material'
import { listRetentionPolicies, setRetentionPolicy } from '../../../api/cloud'
import { keepFor } from './auditLog'

/** How long each kind of record is kept. The Account Owner reads it; a Cloud Administrator changes it. */
export default function RetentionTab({ canEdit }) {
  const [policies, setPolicies] = useState(null)
  const [message, setMessage] = useState(null)
  const [editing, setEditing] = useState(null)
  const [days, setDays] = useState('')
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const res = await listRetentionPolicies()
    if (res.error) setMessage({ severity: 'error', text: res.error })
    setPolicies(res.data?.policies || [])
  }, [])
  useEffect(() => { load() }, [load])

  const valid = /^\d+$/.test(days.trim()) && Number(days) >= 1

  const onSave = async () => {
    setBusy(true)
    setProblem('')
    const res = await setRetentionPolicy(editing.dataClass, {
      retentionDays: Number(days),
      description: editing.description,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    })
    setBusy(false)
    if (res.error) {
      setProblem(res.error)
      return
    }
    setEditing(null)
    setMessage({ severity: 'success', text: 'Saved. The next daily clean-up uses the new period.' })
    await load()
  }

  return (
    <Stack spacing={1.5} sx={{ maxWidth: 720 }} data-testid="audit-retention">
      <Typography color="text.secondary">Records are deleted after this time. Records under legal hold are kept.</Typography>
      {message ? <Alert severity={message.severity} onClose={() => setMessage(null)}>{message.text}</Alert> : null}
      {policies === null ? <CircularProgress size={24} aria-label="Loading" /> : null}
      {(policies || []).map((policy) => (
        <Stack
          key={policy.dataClass} direction="row" spacing={2} alignItems="center" justifyContent="space-between"
          data-testid={`retention-${policy.dataClass}`} sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}
        >
          <Box>
            <Typography fontWeight={600}>{keepFor(policy.retentionDays)}</Typography>
            <Typography variant="body2" color="text.secondary">{policy.description || policy.dataClass}</Typography>
          </Box>
          {canEdit ? (
            <Button
              sx={{ minHeight: 44 }} data-testid={`retention-edit-${policy.dataClass}`}
              onClick={() => { setEditing(policy); setDays(String(policy.retentionDays)); setReason(''); setProblem('') }}
            >
              Change
            </Button>
          ) : null}
        </Stack>
      ))}
      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} fullWidth maxWidth="xs">
        <DialogTitle>Change how long these are kept</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography variant="body2" color="text.secondary">{editing?.description}</Typography>
            {problem ? <Alert severity="error">{problem}</Alert> : null}
            <TextField
              label="Days" value={days} onChange={(e) => setDays(e.target.value)} error={!valid}
              helperText={valid ? 'A shorter time deletes older records at the next daily clean-up.' : 'Type a whole number of days, 1 or more.'}
              inputProps={{ inputMode: 'numeric', 'data-testid': 'retention-days' }}
            />
            <TextField
              label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2}
              helperText="Needed when the time is longer than the standard schedule."
              inputProps={{ 'data-testid': 'retention-reason' }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)}>Cancel</Button>
          <Button variant="contained" disabled={busy || !valid} onClick={onSave} data-testid="retention-save">Save</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
