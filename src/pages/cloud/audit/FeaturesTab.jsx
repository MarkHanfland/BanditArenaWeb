import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Box, CircularProgress, Stack, Switch, Typography } from '@mui/material'
import { listFeatureFlags, setCustomerFeature } from '../../../api/cloud'

/** Features switched on or off for the customer in the header (Cloud Administrator). */
export default function FeaturesTab() {
  const [flags, setFlags] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(async () => {
    const res = await listFeatureFlags()
    setError(res.error || '')
    setFlags(res.data?.flags || [])
  }, [])
  useEffect(() => { load() }, [load])

  const onToggle = async (flag, enabled) => {
    setBusy(flag.flagId)
    const res = await setCustomerFeature(flag.flagId, enabled)
    setBusy('')
    if (res.error) setError(res.error)
    else await load()
  }

  return (
    <Stack spacing={1.5} sx={{ maxWidth: 560 }} data-testid="audit-features">
      <Typography color="text.secondary">These apply to the customer chosen in the header. A change applies at once.</Typography>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {flags === null ? <CircularProgress size={24} aria-label="Loading" /> : null}
      {(flags || []).map((flag) => (
        <Stack key={flag.flagId} direction="row" spacing={2} alignItems="center" justifyContent="space-between" sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}>
          <Box>
            <Typography fontWeight={600}>{flag.description || flag.flagId}</Typography>
            <Typography variant="body2" color="text.secondary">{flag.override ? 'Set for this customer' : 'Standard setting'}</Typography>
          </Box>
          <Switch
            checked={Boolean(flag.enabled)} disabled={busy === flag.flagId} onChange={(e) => onToggle(flag, e.target.checked)}
            inputProps={{ 'aria-label': flag.description || flag.flagId, 'data-testid': `feature-${flag.flagId}` }}
          />
        </Stack>
      ))}
    </Stack>
  )
}
