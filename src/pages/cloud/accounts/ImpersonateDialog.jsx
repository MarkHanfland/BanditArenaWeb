import React, { useState } from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, TextField } from '@mui/material'
import { createImpersonation } from '../../../api/cloud'
import { startImpersonation } from '../../../api/cloud/supportSession'

export const MIN_REASON = 10

/**
 * G-157 / FR-SW-SVC-016: a Cloud Administrator acts as a customer's administrator for 15 minutes.
 * The reason goes into the audit log with the token.
 */
export default function ImpersonateDialog({ customer, onClose, onStarted }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const operatorId = customer?.account?.operatorId || ''
  const ready = reason.trim().length >= MIN_REASON && operatorId

  const start = async () => {
    setBusy(true)
    setError('')
    const res = await createImpersonation(operatorId, reason.trim())
    setBusy(false)
    if (res.error) {
      setError(res.error)
      return
    }
    startImpersonation({
      token: res.data?.token,
      operatorId,
      customerName: customer.name,
      expiresAt: res.data?.expiresAt,
      impersonationId: res.data?.impersonationId,
    })
    onStarted?.(customer)
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" data-testid="impersonate-dialog">
      <DialogTitle>Act as administrator of {customer?.name}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          For 15 minutes the console works as this customer&apos;s administrator. Everything you do is recorded with your name and this reason.
        </DialogContentText>
        {operatorId ? null : <Alert severity="info" sx={{ mb: 2 }}>This customer has no account yet. Add a venue first.</Alert>}
        {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
        <TextField
          label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} fullWidth multiline minRows={2}
          helperText={`At least ${MIN_REASON} characters, for example the ticket you are working on.`}
          inputProps={{ 'data-testid': 'impersonate-reason', maxLength: 500 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} sx={{ minHeight: 44 }}>Cancel</Button>
        <Button variant="contained" onClick={start} disabled={!ready || busy} data-testid="impersonate-start" sx={{ minHeight: 44 }}>
          Act as administrator
        </Button>
      </DialogActions>
    </Dialog>
  )
}
