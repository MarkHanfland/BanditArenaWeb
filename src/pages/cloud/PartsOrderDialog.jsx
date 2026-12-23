import React, { useEffect, useState } from 'react'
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
import { createDevicePartsOrder, listCommerceOfferings, listDevicePartsOrders } from '../../api/cloud'

function usd(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n || 0)
}

const ORDER_STATUS = {
  submitted: 'Waiting for approval',
  approved: 'Approved',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  rejected: 'Rejected',
}

/** G-228: the spare parts this machine can take, from the catalog. */
export function sparesFor(offerings, productId) {
  return (offerings || []).filter((offering) => offering.offeringType === 'spare' && offering.status !== 'retired'
    && (!productId || !Array.isArray(offering.compatibleProductIds) || offering.compatibleProductIds.includes(productId)))
}

/**
 * G-228 / FR-SW-SVC-001: a customer's Account Owner or Venue Administrator orders replacement parts
 * for one of their machines and sees its earlier orders. Fleet staff approve and ship them.
 */
export default function PartsOrderDialog({ machine, onClose }) {
  const [orders, setOrders] = useState([])
  const [spares, setSpares] = useState([])
  const [lines, setLines] = useState([{ skuId: '', quantity: 1 }])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    const [o, c] = await Promise.all([listDevicePartsOrders(machine.instanceId), listCommerceOfferings({ offeringType: 'spare' })])
    setOrders(o.data?.orders || [])
    setSpares(sparesFor(c.data?.offerings, machine.productId))
    if (o.error || c.error) setError(o.error || c.error)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machine.instanceId])

  const chosen = lines.filter((line) => line.skuId)
  const total = chosen.reduce((sum, line) => sum + (Number(spares.find((s) => s.skuId === line.skuId)?.unitPriceUsd) || 0) * (Number(line.quantity) || 1), 0)

  const submit = async () => {
    setSaving(true)
    setError('')
    const res = await createDevicePartsOrder(machine.instanceId, {
      lines: chosen.map((line) => ({ skuId: line.skuId, quantity: Math.max(1, Math.round(Number(line.quantity) || 1)) })),
    })
    setSaving(false)
    if (res.error) {
      setError(res.error)
      return
    }
    setMessage(`Order ${res.data?.order?.orderId || ''} sent. Bandit approves it before it ships.`)
    setLines([{ skuId: '', quantity: 1 }])
    await load()
  }

  const setLine = (i, patch) => setLines(lines.map((line, j) => (j === i ? { ...line, ...patch } : line)))

  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="md" data-testid="parts-order-dialog">
      <DialogTitle>Order parts for {machine.displayName || machine.instanceId}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
          {message && <Alert severity="success" onClose={() => setMessage('')}>{message}</Alert>}
          {lines.map((line, i) => (
            <Stack key={i} direction="row" spacing={1} alignItems="center">
              <TextField select size="small" label="Part" value={line.skuId} sx={{ minWidth: 320 }}
                onChange={(e) => setLine(i, { skuId: e.target.value })} inputProps={{ 'data-testid': `parts-order-sku-${i}` }}>
                {spares.map((spare) => <MenuItem key={spare.skuId} value={spare.skuId}>{spare.name} · {usd(spare.unitPriceUsd)}</MenuItem>)}
              </TextField>
              <TextField size="small" type="number" label="Qty" value={line.quantity} sx={{ width: 90 }}
                inputProps={{ min: 1 }} onChange={(e) => setLine(i, { quantity: e.target.value })} />
              {lines.length > 1 && <Button size="small" onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove</Button>}
            </Stack>
          ))}
          <Stack direction="row" spacing={2} alignItems="center">
            <Button size="small" onClick={() => setLines([...lines, { skuId: '', quantity: 1 }])}>Add a part</Button>
            <Typography variant="body2">Total {usd(total)}</Typography>
          </Stack>
          <Typography variant="subtitle1">Earlier orders</Typography>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>Order</TableCell><TableCell>Parts</TableCell><TableCell>Status</TableCell><TableCell align="right">Total</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {orders.length === 0 && <TableRow><TableCell colSpan={4}>No orders for this machine.</TableCell></TableRow>}
              {orders.map((order) => (
                <TableRow key={order.orderId}>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{order.orderId}</TableCell>
                  <TableCell>{(order.lines || []).map((line) => `${line.quantity} × ${line.name || line.skuId}`).join(', ')}</TableCell>
                  <TableCell><Chip size="small" label={ORDER_STATUS[order.status] || order.status} /></TableCell>
                  <TableCell align="right">{usd(order.totalUsd)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Close</Button>
        <Button variant="contained" disabled={saving || chosen.length === 0} onClick={submit} data-testid="parts-order-submit">Send order</Button>
      </DialogActions>
    </Dialog>
  )
}
