import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import {
  completeMaintenanceWindow,
  createPartsOrder,
  createRma,
  getDeviceLockout,
  listMaintenanceWindows,
  listPartsOrders,
  listRmas,
  lockDevice,
  patchMaintenanceWindow,
  patchPartsOrder,
  patchRma,
  scheduleMaintenanceWindow,
  unlockDevice,
} from '../../../api/cloud'
import { fitsPart, nextStatuses, statusColor, statusLabel, windowBody } from './fieldService'

function when(iso) {
  const ms = Date.parse(iso || '')
  return Number.isFinite(ms) ? new Date(ms).toLocaleString() : '—'
}

function StatusChip({ status }) {
  return <Chip size="small" color={statusColor(status)} label={statusLabel(status)} />
}

/**
 * The status step dialog. A step that fits a part asks for the new serial number, because the
 * cloud writes the maintenance event and the inventory from it (G-219).
 */
function StepDialog({ step, onClose, onDone }) {
  const [comment, setComment] = useState('')
  const [serial, setSerial] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setComment('')
    setSerial('')
  }, [step])
  if (!step) return null
  const fitting = fitsPart(step.kind, step.status)
  const submit = async () => {
    setBusy(true)
    let result
    if (step.kind === 'window' && step.status === 'completed') {
      result = await completeMaintenanceWindow(step.id, { description: comment || undefined, unlock: true })
    } else if (step.kind === 'window') {
      result = await patchMaintenanceWindow(step.id, { status: step.status })
    } else if (step.kind === 'rma') {
      result = await patchRma(step.id, {
        status: step.status,
        ...(comment ? { comment } : {}),
        ...(fitting && serial ? { replacementSerialNumber: serial } : {}),
      })
    } else {
      const components = [...new Set((step.record.lines || []).map((line) => line.componentId).filter(Boolean))]
      result = await patchPartsOrder(step.id, {
        status: step.status,
        ...(comment ? { comment } : {}),
        ...(fitting && serial && components.length === 1 ? { serials: { [components[0]]: serial } } : {}),
      })
    }
    setBusy(false)
    onDone(result.error || null, `${step.id}: ${statusLabel(step.status)}`)
  }
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{statusLabel(step.status)}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Typography variant="body2">{step.id}</Typography>
          {fitting && (
            <>
              <Alert severity="info">This records the part as fitted on the treadmill and writes a maintenance event.</Alert>
              <TextField label="New serial number" value={serial} onChange={(e) => setSerial(e.target.value)} />
            </>
          )}
          <TextField label={step.kind === 'window' && step.status === 'completed' ? 'Work done' : 'Comment'}
            value={comment} onChange={(e) => setComment(e.target.value)} multiline minRows={2} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={busy} onClick={submit}>Confirm</Button>
      </DialogActions>
    </Dialog>
  )
}

function Steps({ kind, record, id, onStep }) {
  return (
    <Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap">
      {nextStatuses(kind, record.status).map((status) => (
        <Button key={status} size="small" color={['rejected', 'cancelled'].includes(status) ? 'error' : 'primary'}
          onClick={() => onStep({ kind, id, status, record })}>
          {statusLabel(status)}
        </Button>
      ))}
    </Stack>
  )
}

/**
 * G-220 / FR-SW-SVC-012: RMAs, parts orders, maintenance windows and service lockout, for a
 * Field Service Technician or Fleet Administrator.
 */
export default function FieldServiceWork() {
  const [tab, setTab] = useState('rma')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null) // { severity, text }
  const [rmas, setRmas] = useState([])
  const [orders, setOrders] = useState([])
  const [windows, setWindows] = useState([])
  const [step, setStep] = useState(null)
  const [rmaForm, setRmaForm] = useState({ instanceId: '', componentId: '', reason: '', ticketId: '' })
  const [orderForm, setOrderForm] = useState({ instanceId: '', skuId: '', quantity: 1 })
  const [windowForm, setWindowForm] = useState({ instanceId: '', startsAt: '', endsAt: '', description: '', ticketId: '', lockOnStart: true })
  const [lockId, setLockId] = useState('')
  const [lockReason, setLockReason] = useState('')
  const [lockout, setLockout] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [r, o, w] = await Promise.all([listRmas(), listPartsOrders(), listMaintenanceWindows()])
    setRmas(r.data?.rmas || [])
    setOrders(o.data?.orders || [])
    setWindows(w.data?.windows || [])
    const failed = r.error || o.error || w.error
    if (failed) setMessage({ severity: 'error', text: failed })
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const report = async (error, done) => {
    setMessage(error ? { severity: 'error', text: error } : { severity: 'success', text: done })
    if (!error) await load()
    return !error
  }

  const submitRma = async () => {
    const { error, data } = await createRma({
      instanceId: rmaForm.instanceId.trim(),
      componentId: rmaForm.componentId.trim(),
      reason: rmaForm.reason.trim(),
      ...(rmaForm.ticketId.trim() ? { ticketId: rmaForm.ticketId.trim() } : {}),
    })
    if (await report(error, `RMA ${data?.rma?.rmaId || ''} requested`)) {
      setRmaForm({ instanceId: '', componentId: '', reason: '', ticketId: '' })
    }
  }

  const submitOrder = async () => {
    const { error, data } = await createPartsOrder({
      instanceId: orderForm.instanceId.trim(),
      lines: [{ skuId: orderForm.skuId.trim(), quantity: Number(orderForm.quantity) || 1 }],
    })
    if (await report(error, `Parts order ${data?.order?.orderId || ''} submitted`)) {
      setOrderForm({ instanceId: '', skuId: '', quantity: 1 })
    }
  }

  const submitWindow = async () => {
    const { body, error: formError } = windowBody(windowForm)
    if (formError) {
      setMessage({ severity: 'error', text: formError })
      return
    }
    const { error } = await scheduleMaintenanceWindow(body)
    if (await report(error, 'Maintenance window scheduled')) {
      setWindowForm({ instanceId: '', startsAt: '', endsAt: '', description: '', ticketId: '', lockOnStart: true })
    }
  }

  const readLockout = async () => {
    const { data, error } = await getDeviceLockout(lockId.trim())
    if (error) setMessage({ severity: 'error', text: error })
    setLockout(error ? null : data)
  }

  const changeLock = async (lock) => {
    const id = lockId.trim()
    const { error } = lock ? await lockDevice(id, lockReason.trim()) : await unlockDevice(id, lockReason.trim())
    await report(error, lock ? `${id} locked for service` : `${id} unlocked`)
    if (!error) {
      setLockReason('')
      await readLockout()
    }
  }

  return (
    <Stack spacing={2} data-testid="field-service-work">
      <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" scrollButtons="auto">
        <Tab label="RMAs" value="rma" data-testid="fs-tab-rma" />
        <Tab label="Parts orders" value="parts" data-testid="fs-tab-parts" />
        <Tab label="Maintenance windows" value="windows" data-testid="fs-tab-windows" />
        <Tab label="Service lockout" value="lockout" data-testid="fs-tab-lockout" />
      </Tabs>
      {loading && <CircularProgress size={24} />}
      {message && <Alert severity={message.severity} onClose={() => setMessage(null)}>{message.text}</Alert>}

      {tab === 'rma' && (
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
            <TextField size="small" label="Treadmill id" value={rmaForm.instanceId} onChange={(e) => setRmaForm({ ...rmaForm, instanceId: e.target.value })} />
            <TextField size="small" label="Component" helperText="On this treadmill's inventory, e.g. hw-drive" value={rmaForm.componentId}
              onChange={(e) => setRmaForm({ ...rmaForm, componentId: e.target.value })} />
            <TextField size="small" label="Reason" value={rmaForm.reason} onChange={(e) => setRmaForm({ ...rmaForm, reason: e.target.value })} sx={{ flex: 1 }} />
            <TextField size="small" label="Ticket" value={rmaForm.ticketId} onChange={(e) => setRmaForm({ ...rmaForm, ticketId: e.target.value })} />
            <Button variant="contained" onClick={submitRma}
              disabled={!rmaForm.instanceId.trim() || !rmaForm.componentId.trim() || !rmaForm.reason.trim()}>
              Request RMA
            </Button>
          </Stack>
          <Table size="small" data-testid="rma-table">
            <TableHead>
              <TableRow>
                <TableCell>RMA</TableCell><TableCell>Treadmill</TableCell><TableCell>Component</TableCell>
                <TableCell>Reason</TableCell><TableCell>Status</TableCell><TableCell>Updated</TableCell><TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {rmas.length === 0 && <TableRow><TableCell colSpan={7}>No RMAs.</TableCell></TableRow>}
              {rmas.map((rma) => (
                <TableRow key={rma.rmaId}>
                  <TableCell>{rma.rmaId}</TableCell>
                  <TableCell>{rma.instanceId}</TableCell>
                  <TableCell>{rma.componentId}{rma.partNumber ? ` · ${rma.partNumber}` : ''}</TableCell>
                  <TableCell>{rma.reason}</TableCell>
                  <TableCell><StatusChip status={rma.status} /></TableCell>
                  <TableCell>{when(rma.updatedAt)}</TableCell>
                  <TableCell><Steps kind="rma" record={rma} id={rma.rmaId} onStep={setStep} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Stack>
      )}

      {tab === 'parts' && (
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
            <TextField size="small" label="Treadmill id" value={orderForm.instanceId} onChange={(e) => setOrderForm({ ...orderForm, instanceId: e.target.value })} />
            <TextField size="small" label="Spare SKU" helperText="e.g. BA-SPARE-MEMBRANE" value={orderForm.skuId}
              onChange={(e) => setOrderForm({ ...orderForm, skuId: e.target.value })} />
            <TextField size="small" type="number" label="Quantity" value={orderForm.quantity}
              onChange={(e) => setOrderForm({ ...orderForm, quantity: e.target.value })} sx={{ maxWidth: 110 }} />
            <Button variant="contained" onClick={submitOrder} disabled={!orderForm.instanceId.trim() || !orderForm.skuId.trim()}>
              Order parts
            </Button>
          </Stack>
          <Table size="small" data-testid="parts-table">
            <TableHead>
              <TableRow>
                <TableCell>Order</TableCell><TableCell>Treadmill</TableCell><TableCell>Parts</TableCell>
                <TableCell>Ordered by</TableCell><TableCell>Status</TableCell><TableCell>Updated</TableCell><TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {orders.length === 0 && <TableRow><TableCell colSpan={7}>No parts orders.</TableCell></TableRow>}
              {orders.map((order) => (
                <TableRow key={order.orderId}>
                  <TableCell>{order.orderId}</TableCell>
                  <TableCell>{order.instanceId}</TableCell>
                  <TableCell>{(order.lines || []).map((line) => `${line.quantity} × ${line.name || line.skuId}`).join(', ')}</TableCell>
                  <TableCell>{order.orderedBy === 'customer' ? 'Customer' : 'Fleet'}</TableCell>
                  <TableCell><StatusChip status={order.status} /></TableCell>
                  <TableCell>{when(order.updatedAt)}</TableCell>
                  <TableCell><Steps kind="partsOrder" record={order} id={order.orderId} onStep={setStep} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Stack>
      )}

      {tab === 'windows' && (
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
            <TextField size="small" label="Treadmill id" value={windowForm.instanceId} onChange={(e) => setWindowForm({ ...windowForm, instanceId: e.target.value })} />
            <TextField size="small" type="datetime-local" label="Starts" InputLabelProps={{ shrink: true }} value={windowForm.startsAt}
              onChange={(e) => setWindowForm({ ...windowForm, startsAt: e.target.value })} />
            <TextField size="small" type="datetime-local" label="Ends" InputLabelProps={{ shrink: true }} value={windowForm.endsAt}
              onChange={(e) => setWindowForm({ ...windowForm, endsAt: e.target.value })} />
            <TextField size="small" label="Work planned" value={windowForm.description}
              onChange={(e) => setWindowForm({ ...windowForm, description: e.target.value })} sx={{ flex: 1 }} />
            <FormControlLabel control={<Checkbox checked={windowForm.lockOnStart}
              onChange={(e) => setWindowForm({ ...windowForm, lockOnStart: e.target.checked })} />} label="Lock at start" />
            <Button variant="contained" onClick={submitWindow}>Schedule</Button>
          </Stack>
          <Table size="small" data-testid="windows-table">
            <TableHead>
              <TableRow>
                <TableCell>Window</TableCell><TableCell>Treadmill</TableCell><TableCell>Starts</TableCell>
                <TableCell>Ends</TableCell><TableCell>Work</TableCell><TableCell>Status</TableCell><TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {windows.length === 0 && <TableRow><TableCell colSpan={7}>No maintenance windows.</TableCell></TableRow>}
              {windows.map((window) => (
                <TableRow key={window.windowId}>
                  <TableCell>{window.windowId}</TableCell>
                  <TableCell>{window.instanceId}</TableCell>
                  <TableCell>{when(window.startsAt)}</TableCell>
                  <TableCell>{when(window.endsAt)}</TableCell>
                  <TableCell>{window.description || '—'}</TableCell>
                  <TableCell><StatusChip status={window.status} /></TableCell>
                  <TableCell><Steps kind="window" record={window} id={window.windowId} onStep={setStep} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Stack>
      )}

      {tab === 'lockout' && (
        <Stack spacing={2} sx={{ maxWidth: 640 }}>
          <Typography variant="body2" color="text.secondary">
            A locked treadmill starts no session until it is unlocked. Every lock and unlock is recorded.
          </Typography>
          <Stack direction="row" spacing={1.5}>
            <TextField size="small" label="Treadmill id" value={lockId} onChange={(e) => setLockId(e.target.value)} />
            <Button variant="outlined" onClick={readLockout} disabled={!lockId.trim()}>Look up</Button>
          </Stack>
          {lockout && (
            <Stack spacing={1.5} data-testid="lockout-status">
              <Typography>
                {lockout.maintenanceLocked
                  ? `Locked ${when(lockout.lockedAt)} by ${lockout.lockedBy || 'unknown'}: ${lockout.lockReason || 'no reason given'}`
                  : `Not locked (status ${lockout.status || 'unknown'})`}
              </Typography>
              <TextField size="small" label="Reason" value={lockReason} onChange={(e) => setLockReason(e.target.value)} />
              <Stack direction="row" spacing={1}>
                {lockout.maintenanceLocked
                  ? <Button variant="contained" onClick={() => changeLock(false)}>Unlock</Button>
                  : <Button variant="contained" color="warning" disabled={!lockReason.trim()} onClick={() => changeLock(true)}>Lock for service</Button>}
              </Stack>
              {(lockout.history || []).length > 0 && (
                <Table size="small">
                  <TableBody>
                    {lockout.history.slice(-10).reverse().map((entry, i) => (
                      <TableRow key={i}>
                        <TableCell>{when(entry.at || entry.createdAt)}</TableCell>
                        <TableCell>{entry.action || entry.event || ''}</TableCell>
                        <TableCell>{entry.reason || ''}</TableCell>
                        <TableCell>{entry.by || entry.actor || ''}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Stack>
          )}
        </Stack>
      )}

      <StepDialog
        step={step}
        onClose={() => setStep(null)}
        onDone={async (error, done) => {
          setStep(null)
          await report(error, done)
        }}
      />
    </Stack>
  )
}
