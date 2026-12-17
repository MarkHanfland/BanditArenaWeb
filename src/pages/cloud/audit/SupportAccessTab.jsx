import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, Chip, CircularProgress, Stack, Typography } from '@mui/material'
import { endSupportGrant, listSupportGrants } from '../../../api/cloud'
import { grantState } from './auditLog'

const when = (iso) => (iso ? new Date(iso).toLocaleString() : '')

/** Each time Bandit support could read this customer's records, and a way to stop it early. */
export default function SupportAccessTab() {
  const [grants, setGrants] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    const res = await listSupportGrants()
    setError(res.error || '')
    setGrants(res.data?.grants || [])
  }, [])
  useEffect(() => { load() }, [load])

  const onEnd = async (grantId) => {
    setBusy(grantId)
    const res = await endSupportGrant(grantId)
    setBusy('')
    if (res.error) setError(res.error)
    else await load()
  }

  return (
    <Stack spacing={1.5} sx={{ maxWidth: 720 }} data-testid="audit-support">
      <Typography color="text.secondary">
        Bandit support can read your records only for an open ticket and only for a limited time. They cannot change anything.
      </Typography>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {grants === null ? <CircularProgress size={24} aria-label="Loading" /> : null}
      {grants?.length === 0 && !error ? <Typography>Bandit support has not opened your records.</Typography> : null}
      {(grants || []).map((grant) => {
        const state = grantState(grant)
        return (
          <Stack
            key={grant.grantId} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between"
            data-testid={`support-grant-${grant.grantId}`} sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}
          >
            <Box sx={{ overflowWrap: 'anywhere' }}>
              <Typography fontWeight={600}>
                {grant.agentName} <Chip size="small" label={state} color={state === 'Active' ? 'warning' : 'default'} sx={{ ml: 1 }} />
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Ticket {grant.ticketId} · {when(grant.createdAt)} to {when(grant.endedAt || grant.expiresAt)}
              </Typography>
              <Typography variant="body2">{grant.reason}</Typography>
            </Box>
            {state === 'Active' ? (
              <Button
                color="error" variant="outlined" disabled={busy === grant.grantId} onClick={() => onEnd(grant.grantId)}
                data-testid={`support-grant-end-${grant.grantId}`} sx={{ minHeight: 44, flexShrink: 0 }}
              >
                End access now
              </Button>
            ) : null}
          </Stack>
        )
      })}
    </Stack>
  )
}
