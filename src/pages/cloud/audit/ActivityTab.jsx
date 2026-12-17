import React, { useCallback, useEffect, useState } from 'react'
import { Alert, Box, Button, CircularProgress, MenuItem, Stack, TextField, Typography } from '@mui/material'
import DarkDateField from '../../../components/shared/DarkDateField'
import { listAuditLogs } from '../../../api/cloud'
import { AREAS, actorLabel, dayRange, detailLines, eventLabel, mergeOlder } from './auditLog'

const PAGE = 50

/** Who did what, newest first. Read only: nobody can change or delete an entry. */
export default function ActivityTab() {
  const [area, setArea] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [rows, setRows] = useState(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const fetchPage = useCallback(
    (before) => listAuditLogs({ resourceType: area, ...dayRange(from, to), ...(before ? { to: before } : {}), limit: PAGE }),
    [area, from, to],
  )

  useEffect(() => {
    let live = true
    setRows(null)
    setError('')
    fetchPage().then((res) => {
      if (!live) return
      if (res.error) {
        setError(res.error)
        setRows([])
        return
      }
      const entries = res.data?.entries || []
      setRows(entries)
      setMore(entries.length === PAGE)
    })
    return () => { live = false }
  }, [fetchPage])

  const older = async () => {
    setBusy(true)
    const res = await fetchPage(rows[rows.length - 1].at)
    setBusy(false)
    if (res.error) {
      setError(res.error)
      return
    }
    const entries = res.data?.entries || []
    const next = mergeOlder(rows, entries)
    setRows(next)
    setMore(entries.length === PAGE && next.length > rows.length)
  }

  return (
    <Stack spacing={2} data-testid="audit-activity">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField
          select size="small" label="Show" value={area} onChange={(e) => setArea(e.target.value)}
          SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}
          sx={{ minWidth: 200 }} data-testid="audit-area"
        >
          {AREAS.map(([id, label]) => <MenuItem key={id || 'all'} value={id}>{label}</MenuItem>)}
        </TextField>
        <DarkDateField label="From" testId="audit-from" value={from} onChange={(e) => setFrom(e.target.value)} />
        <DarkDateField label="To" testId="audit-to" value={to} onChange={(e) => setTo(e.target.value)} />
      </Stack>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {rows === null ? <CircularProgress size={24} aria-label="Loading" /> : null}
      {rows?.length === 0 && !error ? <Typography color="text.secondary">Nothing was recorded for this choice.</Typography> : null}
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {(rows || []).map((row) => (
          <Box component="li" key={row.auditId} data-testid="audit-row" sx={{ py: 1.25, borderBottom: 1, borderColor: 'divider' }}>
            <Typography fontWeight={600}>{eventLabel(row.action)}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
              {new Date(row.at).toLocaleString()} · {actorLabel(row.actor)}{row.resourceId ? ` · ${row.resourceId}` : ''}
            </Typography>
            {detailLines(row.details).length ? (
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{detailLines(row.details).join(' · ')}</Typography>
            ) : null}
          </Box>
        ))}
      </Box>
      {more ? (
        <Button onClick={older} disabled={busy} data-testid="audit-older" sx={{ alignSelf: 'flex-start', minHeight: 44 }}>
          {busy ? 'Loading…' : 'Show older'}
        </Button>
      ) : null}
    </Stack>
  )
}
