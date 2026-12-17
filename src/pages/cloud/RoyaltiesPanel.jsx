import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import { getRoyaltyReport } from '../../api/cloud'

function usd(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n || 0)
}

function isoDateUtc(d) {
  return d.toISOString().slice(0, 10)
}

/** Play-time royalty statement for the active operator. FR-SW-SVC-002 / FR-SW-SVC-024. */
export default function RoyaltiesPanel({ active = true }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState(null)

  const load = useCallback(async (query = {}) => {
    setLoading(true)
    const period = query.from || query.to ? 'custom' : 'all'
    const { data, error: apiError } = await getRoyaltyReport({ ...query, period })
    if (apiError) {
      setError(apiError)
      setReport(null)
    } else {
      setReport(data)
      setError('')
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!active) return undefined
    load(from || to ? { from, to } : {})
    return undefined
    // Load when the tab opens. Apply / All / 30 days refetch explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  if (!active) return null

  const rows = report?.rows || []
  return (
    <Stack spacing={2} data-testid="media-royalties">
      <Typography variant="h6">Royalties & Usage</Typography>
      <Typography variant="body2" color="text.secondary">
        Minutes × price per minute from session play-time for this customer. Commerce Revenue is a different ledger.
      </Typography>
      <Stack direction="row" flexWrap="wrap" gap={1.5} alignItems="center">
        <TextField
          label="From"
          type="date"
          size="small"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          InputLabelProps={{ shrink: true }}
          data-testid="media-royalties-from"
        />
        <TextField
          label="To"
          type="date"
          size="small"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          InputLabelProps={{ shrink: true }}
          data-testid="media-royalties-to"
        />
        <Button
          variant="contained"
          size="small"
          disabled={loading}
          onClick={() => load({ from, to })}
          data-testid="media-royalties-apply"
        >
          Apply
        </Button>
        <Button
          variant="outlined"
          size="small"
          disabled={loading}
          onClick={() => {
            setFrom('')
            setTo('')
            load({})
          }}
          data-testid="media-royalties-all"
        >
          All
        </Button>
        <Button
          variant="outlined"
          size="small"
          disabled={loading}
          onClick={() => {
            const end = isoDateUtc(new Date())
            const start = isoDateUtc(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000))
            setFrom(start)
            setTo(end)
            load({ from: start, to: end })
          }}
          data-testid="media-royalties-30d"
        >
          Last 30 days
        </Button>
      </Stack>
      {loading && <CircularProgress size={24} />}
      {error && <Alert severity="error">{error}</Alert>}
      {!loading && report && (
        <>
          <Table size="small" data-testid="media-royalties-table">
            <TableHead>
              <TableRow>
                <TableCell>Title</TableCell>
                <TableCell>Media ID</TableCell>
                <TableCell align="right">Minutes</TableCell>
                <TableCell align="right">$/min</TableCell>
                <TableCell align="right">Revenue</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.mediaId}>
                  <TableCell>{row.name}</TableCell>
                  <TableCell>{row.mediaId}</TableCell>
                  <TableCell align="right">{row.minutes}</TableCell>
                  <TableCell align="right">{usd(row.pricePerMinute)}</TableCell>
                  <TableCell align="right">{usd(row.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Typography variant="subtitle1" data-testid="media-royalties-total">
            Total · {rows.reduce((sum, row) => sum + (row.minutes || 0), 0)} min ·{' '}
            {usd(rows.reduce((sum, row) => sum + (row.revenue || 0), 0))}
            {report.period ? ` · ${report.period}` : ''}
          </Typography>
        </>
      )}
    </Stack>
  )
}
