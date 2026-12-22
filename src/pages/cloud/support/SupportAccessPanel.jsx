import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Chip, CircularProgress, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { endMySupportAccess, listMySupportAccess, requestSupportAccess } from '../../../api/cloud'
import {
  endSupportSession, getSupportSession, startSupportAccess, subscribeSupportSession,
} from '../../../api/cloud/supportSession'

export const MAX_HOURS = 8
const when = (iso) => (iso ? new Date(iso).toLocaleString() : '')

/** Active, Expired, or Ended, as the agent sees each grant. Exported for tests. */
export function grantStatus(grant, nowMs = Date.now()) {
  if (grant?.status === 'ended') return 'Ended'
  const ends = Date.parse(grant?.expiresAt || '')
  return Number.isFinite(ends) && ends > nowMs ? 'Active' : 'Expired'
}

/** The request form is ready to send. Exported for tests. */
export function requestReady({ tenantId, ticketId, reason }) {
  const length = String(reason || '').trim().length
  return Boolean(String(tenantId || '').trim() && String(ticketId || '').trim() && length >= 10 && length <= 500)
}

/**
 * G-157 / FR-SW-AUTH-017: a Support Agent asks to read one customer's records for an open ticket,
 * uses the access in this console, and ends it. Access is read-only and lasts at most 8 hours.
 */
export default function SupportAccessPanel() {
  const [grants, setGrants] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [form, setForm] = useState({ tenantId: '', ticketId: '', reason: '', hours: MAX_HOURS })
  const [inUse, setInUse] = useState(() => getSupportSession())
  useEffect(() => subscribeSupportSession(() => setInUse(getSupportSession())), [])

  const load = useCallback(async () => {
    const res = await listMySupportAccess()
    setError(res.error || '')
    setGrants(res.data?.grants || [])
  }, [])
  useEffect(() => { load() }, [load])

  const ask = async () => {
    setBusy('request')
    setError('')
    const res = await requestSupportAccess({
      tenantId: form.tenantId.trim(), ticketId: form.ticketId.trim(), reason: form.reason.trim(), hours: Number(form.hours),
    })
    setBusy('')
    if (res.error) {
      setError(res.error)
      return
    }
    setForm({ tenantId: '', ticketId: '', reason: '', hours: MAX_HOURS })
    if (res.data?.grant) startSupportAccess(res.data.grant)
    await load()
  }

  const end = async (grant) => {
    setBusy(grant.grantId)
    const res = await endMySupportAccess(grant.grantId)
    setBusy('')
    if (inUse?.grantId === grant.grantId) endSupportSession()
    if (res.error) setError(res.error)
    else await load()
  }

  return (
    <Stack spacing={2} data-testid="support-access-panel">
      <Typography variant="h6">Customer access for a ticket</Typography>
      <Typography color="text.secondary">
        Ask to read one customer&apos;s records for an open ticket of theirs. Access is read-only, lasts at most {MAX_HOURS} hours,
        ends when the ticket closes, and the customer&apos;s Account Owners are told.
      </Typography>
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'flex-start' }}>
        <TextField
          size="small" label="Customer account id" value={form.tenantId}
          onChange={(event) => setForm({ ...form, tenantId: event.target.value })}
          inputProps={{ 'data-testid': 'support-access-tenant' }} sx={{ minWidth: 200 }}
        />
        <TextField
          size="small" label="Ticket id" value={form.ticketId}
          onChange={(event) => setForm({ ...form, ticketId: event.target.value })}
          inputProps={{ 'data-testid': 'support-access-ticket' }} sx={{ minWidth: 160 }}
        />
        <TextField
          size="small" label="Reason" value={form.reason}
          onChange={(event) => setForm({ ...form, reason: event.target.value })}
          helperText="10 to 500 characters"
          inputProps={{ 'data-testid': 'support-access-reason', maxLength: 500 }} sx={{ flex: 1, minWidth: 220 }}
        />
        <TextField
          select size="small" label="Hours" value={form.hours}
          onChange={(event) => setForm({ ...form, hours: event.target.value })} sx={{ width: 100 }}
          data-testid="support-access-hours"
        >
          {[1, 2, 4, MAX_HOURS].map((h) => <MenuItem key={h} value={h}>{h}</MenuItem>)}
        </TextField>
        <Button
          variant="contained" onClick={ask} disabled={!requestReady(form) || busy === 'request'}
          data-testid="support-access-request" sx={{ minHeight: 44, whiteSpace: 'nowrap' }}
        >
          Request access
        </Button>
      </Stack>

      {grants === null ? <CircularProgress size={24} aria-label="Loading" /> : null}
      {grants?.length === 0 && !error ? <Typography color="text.secondary">You have not asked for access yet.</Typography> : null}
      {(grants || []).map((grant) => {
        const status = grantStatus(grant)
        const using = inUse?.kind === 'support' && inUse.grantId === grant.grantId
        return (
          <Stack
            key={grant.grantId} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}
            justifyContent="space-between" data-testid={`support-access-${grant.grantId}`}
            sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}
          >
            <Box sx={{ overflowWrap: 'anywhere' }}>
              <Typography fontWeight={600}>
                {grant.tenantId} · ticket {grant.ticketId}
                <Chip size="small" label={using ? 'In use' : status} color={status === 'Active' ? 'warning' : 'default'} sx={{ ml: 1 }} />
              </Typography>
              <Typography variant="body2" color="text.secondary">{when(grant.createdAt)} to {when(grant.endedAt || grant.expiresAt)}</Typography>
              <Typography variant="body2">{grant.reason}</Typography>
            </Box>
            {status === 'Active' ? (
              <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
                {using ? (
                  <Button onClick={endSupportSession} sx={{ minHeight: 44 }} data-testid={`support-access-stop-${grant.grantId}`}>Stop using</Button>
                ) : (
                  <Button variant="outlined" onClick={() => startSupportAccess(grant)} sx={{ minHeight: 44 }} data-testid={`support-access-use-${grant.grantId}`}>
                    Use
                  </Button>
                )}
                <Button color="error" variant="outlined" disabled={busy === grant.grantId} onClick={() => end(grant)} sx={{ minHeight: 44 }} data-testid={`support-access-end-${grant.grantId}`}>
                  End access
                </Button>
              </Stack>
            ) : null}
          </Stack>
        )
      })}
    </Stack>
  )
}
