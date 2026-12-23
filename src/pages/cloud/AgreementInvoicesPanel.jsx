import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'
import {
  generateAgreementInvoice,
  getInvoiceDetail,
  issueCreditNote,
  listBillingInvoices,
  recordInvoicePayment,
} from '../../api/cloud'
import { invoiceMoneyBody, invoiceStatus, previousPeriod } from './agreements'

function usd(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n || 0)
}

function day(value) {
  const ms = Date.parse(value || '')
  return Number.isFinite(ms) ? new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'
}

/**
 * G-230 / FR-SW-SVC-024: invoices billed from agreements. The cloud bills the month before on the
 * 5th of each month; a Cloud Administrator can also bill a month by hand, record a payment or issue
 * a credit note. Others read.
 */
export default function AgreementInvoicesPanel({ agreements = [], canManage = false, refreshKey = 0 }) {
  const [invoices, setInvoices] = useState([])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [generate, setGenerate] = useState({ agreementId: '', period: previousPeriod() })
  const [detail, setDetail] = useState(null) // { invoice, receipts, creditNotes, balanceUsd }
  const [money, setMoney] = useState(null) // { kind: 'payment' | 'credit', amountUsd, transactionId, paidAt, reason }

  const load = useCallback(async () => {
    const res = await listBillingInvoices()
    setError(res.error || '')
    setInvoices((res.data?.invoices || []).filter((invoice) => invoice.source === 'agreement'))
  }, [])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  const open = async (invoiceId) => {
    const res = await getInvoiceDetail(invoiceId)
    if (res.error) setError(res.error)
    else setDetail(res.data)
  }

  const billable = agreements.filter((agreement) => ['active', 'past_due', 'suspended'].includes(agreement.status))

  const bill = async () => {
    const res = await generateAgreementInvoice({ agreementId: generate.agreementId, period: generate.period })
    if (res.error) {
      setError(res.error)
      return
    }
    setMessage(`Invoice ${res.data?.invoice?.invoiceId || ''} issued`)
    await load()
  }

  const saveMoney = async () => {
    const { body, error: problem } = invoiceMoneyBody(money.kind, money)
    if (problem) {
      setError(problem)
      return
    }
    const id = detail.invoice.invoiceId
    const res = money.kind === 'payment' ? await recordInvoicePayment(id, body) : await issueCreditNote(id, body)
    if (res.error) {
      setError(res.error)
      return
    }
    setMessage(money.kind === 'payment' ? 'Payment recorded; a receipt was sent' : 'Credit note issued')
    setMoney(null)
    await Promise.all([load(), open(id)])
  }

  return (
    <Stack spacing={1.5} data-testid="agreement-invoices">
      <Typography variant="h6">Agreement invoices</Typography>
      <Typography variant="body2" color="text.secondary">
        Each month's invoice is issued on the 5th of the next month (UTC) for every active, past-due or suspended agreement.
      </Typography>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
      {canManage && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
          <TextField select size="small" label="Agreement" value={generate.agreementId} sx={{ minWidth: 240 }}
            onChange={(e) => setGenerate({ ...generate, agreementId: e.target.value })} data-testid="invoice-agreement">
            {billable.map((agreement) => <MenuItem key={agreement.agreementId} value={agreement.agreementId}>{agreement.agreementId}</MenuItem>)}
          </TextField>
          <TextField size="small" type="month" label="Month" value={generate.period} InputLabelProps={{ shrink: true }}
            onChange={(e) => setGenerate({ ...generate, period: e.target.value })} />
          <Button variant="outlined" disabled={!generate.agreementId || !generate.period} onClick={bill} data-testid="invoice-generate">
            Issue invoice now
          </Button>
        </Stack>
      )}
      <Table size="small" data-testid="agreement-invoices-table">
        <TableHead>
          <TableRow>
            <TableCell>Invoice</TableCell>
            <TableCell>Agreement</TableCell>
            <TableCell>Month</TableCell>
            <TableCell>Status</TableCell>
            <TableCell align="right">Total</TableCell>
            <TableCell align="right">Paid</TableCell>
            <TableCell>Due</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {invoices.length === 0 && <TableRow><TableCell colSpan={8}>No agreement invoices.</TableCell></TableRow>}
          {invoices.map((invoice) => {
            const status = invoiceStatus(invoice)
            return (
              <TableRow key={invoice.invoiceId} data-testid={`agreement-invoice-${invoice.invoiceId}`}>
                <TableCell sx={{ fontFamily: 'monospace' }}>{invoice.invoiceId}</TableCell>
                <TableCell sx={{ fontFamily: 'monospace' }}>{invoice.agreementId}</TableCell>
                <TableCell>{invoice.period}</TableCell>
                <TableCell><Chip size="small" color={status.color} label={status.label} /></TableCell>
                <TableCell align="right">{usd(invoice.totalUsd)}</TableCell>
                <TableCell align="right">{usd(invoice.paidUsd)}</TableCell>
                <TableCell>{day(invoice.dueAt)}</TableCell>
                <TableCell><Button size="small" onClick={() => open(invoice.invoiceId)}>Open</Button></TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      <Dialog open={Boolean(detail)} onClose={() => { setDetail(null); setMoney(null) }} fullWidth maxWidth="md">
        <DialogTitle>Invoice {detail?.invoice?.invoiceId}</DialogTitle>
        <DialogContent>
          {detail && (
            <Stack spacing={2} sx={{ pt: 1 }} data-testid="invoice-detail">
              <Typography variant="body2">
                {detail.invoice.agreementId} · {detail.invoice.period} · issued {day(detail.invoice.issuedAt)} · due {day(detail.invoice.dueAt)}
              </Typography>
              <Table size="small">
                <TableHead><TableRow><TableCell>Line</TableCell><TableCell align="right">Amount</TableCell></TableRow></TableHead>
                <TableBody>
                  {(detail.invoice.lines || []).map((line, i) => (
                    <TableRow key={`${line.kind || 'line'}-${i}`}>
                      <TableCell>{line.description || line.kind}{line.deviceId ? ` · ${line.deviceId}` : ''}</TableCell>
                      <TableCell align="right">{usd(line.amountUsd)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow><TableCell><b>Total</b></TableCell><TableCell align="right"><b>{usd(detail.invoice.totalUsd)}</b></TableCell></TableRow>
                </TableBody>
              </Table>
              <Typography variant="subtitle2">Payments</Typography>
              {(detail.receipts || []).length === 0 ? <Typography variant="body2" color="text.secondary">None.</Typography> : (
                detail.receipts.map((receipt) => (
                  <Typography key={receipt.receiptId} variant="body2">
                    {day(receipt.paidAt)} · {usd(receipt.amountUsd)} · {receipt.transactionId} · receipt {receipt.receiptId}
                  </Typography>
                ))
              )}
              <Typography variant="subtitle2">Credit notes</Typography>
              {(detail.creditNotes || []).length === 0 ? <Typography variant="body2" color="text.secondary">None.</Typography> : (
                detail.creditNotes.map((note) => (
                  <Typography key={note.creditNoteId} variant="body2">
                    {day(note.issuedAt)} · {usd(note.amountUsd)} · {note.reason} · {note.creditNoteId}
                  </Typography>
                ))
              )}
              <Typography variant="subtitle1" data-testid="invoice-balance">Balance {usd(detail.balanceUsd)}</Typography>
              {canManage && money && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <TextField size="small" label="Amount (USD)" value={money.amountUsd} onChange={(e) => setMoney({ ...money, amountUsd: e.target.value })} />
                  {money.kind === 'payment' ? (
                    <>
                      <TextField size="small" label="Payment reference" value={money.transactionId} onChange={(e) => setMoney({ ...money, transactionId: e.target.value })} />
                      <TextField size="small" type="date" label="Paid on" InputLabelProps={{ shrink: true }} value={money.paidAt} onChange={(e) => setMoney({ ...money, paidAt: e.target.value })} />
                    </>
                  ) : (
                    <TextField size="small" label="Reason" value={money.reason} onChange={(e) => setMoney({ ...money, reason: e.target.value })} sx={{ minWidth: 260 }} />
                  )}
                  <Button variant="contained" onClick={saveMoney}>{money.kind === 'payment' ? 'Record payment' : 'Issue credit note'}</Button>
                  <Button onClick={() => setMoney(null)}>Cancel</Button>
                </Stack>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {canManage && detail && !money && detail.invoice.status !== 'paid' && (
            <Button onClick={() => setMoney({ kind: 'payment', amountUsd: String(detail.balanceUsd || ''), transactionId: '', paidAt: '' })} data-testid="invoice-record-payment">
              Record payment
            </Button>
          )}
          {canManage && detail && !money && (
            <Button onClick={() => setMoney({ kind: 'credit', amountUsd: '', reason: '' })} data-testid="invoice-credit-note">Issue credit note</Button>
          )}
          <Button onClick={() => { setDetail(null); setMoney(null) }}>Close</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
