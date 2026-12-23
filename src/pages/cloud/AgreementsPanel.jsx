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
  acceptPlacementException,
  activateCommerceAgreement,
  attachCommerceAgreementDevice,
  closePlacementStatement,
  createCommerceAgreement,
  createPlacementStatement,
  listCommerceAgreements,
  listPlacementStatements,
  transitionCommerceAgreement,
} from '../../api/cloud'
import {
  AGREEMENT_TYPES,
  agreementActions,
  agreementStatus,
  agreementTypeLabel,
  draftAgreementBody,
  exceptionLabel,
  openExceptions,
  previousPeriod,
} from './agreements'
import AgreementInvoicesPanel from './AgreementInvoicesPanel'

function usd(n) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(n || 0)
}

function day(value) {
  const ms = Date.parse(value || '')
  return Number.isFinite(ms) ? new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'
}

const EMPTY_DRAFT = { agreementType: 'lease', planId: '', termStart: '', termEnd: '', deviceIds: '', maintenancePlanId: '', paidInFull: false }

/**
 * G-233 / FR-SW-SVC-021, SVC-023, SVC-024: agreements and their monthly placement statements.
 * A Cloud Administrator creates, activates and changes agreements and closes statements. An Account
 * Owner reads their own and resolves statement exceptions; a Billing Admin reads.
 */
export default function AgreementsPanel({ caps, active = true }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [agreements, setAgreements] = useState([])
  const [statements, setStatements] = useState([])
  const [draftOpen, setDraftOpen] = useState(false)
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [change, setChange] = useState(null) // { agreement, action, reason, until }
  const [attach, setAttach] = useState(null) // { agreement, deviceId }
  const [period, setPeriod] = useState(previousPeriod())
  const canManage = Boolean(caps?.cloudAdmin)
  const canResolve = Boolean(caps?.accountOwner)

  const load = useCallback(async () => {
    setLoading(true)
    const [agreementsRes, statementsRes] = await Promise.all([listCommerceAgreements(), listPlacementStatements()])
    if (agreementsRes.error) setError(agreementsRes.error)
    else setError('')
    setAgreements(agreementsRes.data?.agreements || [])
    setStatements(statementsRes.data?.statements || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    if (active) load()
  }, [active, load])

  const run = async (promise, done) => {
    setMessage('')
    const { error: apiError } = await promise
    if (apiError) {
      setMessage(apiError)
      return false
    }
    setMessage(done)
    await load()
    return true
  }

  const submitDraft = async () => {
    const { body, error: formError } = draftAgreementBody(draft)
    if (formError) {
      setMessage(formError)
      return
    }
    if (await run(createCommerceAgreement(body), 'Draft agreement created')) {
      setDraftOpen(false)
      setDraft(EMPTY_DRAFT)
    }
  }

  const submitChange = async () => {
    const { agreement, action, reason, until } = change
    const payload = { action, ...(reason ? { reason } : {}), ...(until ? { until: new Date(until).toISOString() } : {}) }
    if (await run(transitionCommerceAgreement(agreement.agreementId, payload), `${action.label} done`)) setChange(null)
  }

  const submitAttach = async () => {
    if (await run(attachCommerceAgreementDevice(attach.agreement.agreementId, attach.deviceId.trim()), 'Machine added')) {
      setAttach(null)
    }
  }

  const placements = agreements.filter((agreement) => agreement.agreementType === 'placement')

  return (
    <Stack spacing={2} data-testid="agreements-panel">
      {loading && <CircularProgress size={24} />}
      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity="info" onClose={() => setMessage('')} data-testid="agreements-message">{message}</Alert>}

      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h6">Agreements</Typography>
        {canManage && (
          <Button variant="contained" onClick={() => setDraftOpen(true)} data-testid="agreement-new">New agreement</Button>
        )}
      </Stack>
      <Table size="small" data-testid="agreements-table">
        <TableHead>
          <TableRow>
            <TableCell>Agreement</TableCell>
            <TableCell>Type</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Plan</TableCell>
            <TableCell>Term</TableCell>
            <TableCell>Machines</TableCell>
            <TableCell>Maintenance</TableCell>
            {canManage && <TableCell align="right">Actions</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {agreements.length === 0 && !loading && (
            <TableRow><TableCell colSpan={canManage ? 8 : 7}>No agreements.</TableCell></TableRow>
          )}
          {agreements.map((agreement) => {
            const status = agreementStatus(agreement.status)
            return (
              <TableRow key={agreement.agreementId} data-testid={`agreement-row-${agreement.agreementId}`}>
                <TableCell sx={{ fontFamily: 'monospace' }}>{agreement.agreementId}</TableCell>
                <TableCell>{agreementTypeLabel(agreement.agreementType)}</TableCell>
                <TableCell>
                  <Chip size="small" label={status.label} color={status.color} />
                  {agreement.status === 'past_due' && agreement.graceExtendedUntil && (
                    <Typography variant="caption" display="block">Grace to {day(agreement.graceExtendedUntil)}</Typography>
                  )}
                </TableCell>
                <TableCell>{agreement.planId}</TableCell>
                <TableCell>{day(agreement.termStart)} – {agreement.termEnd ? day(agreement.termEnd) : 'open'}</TableCell>
                <TableCell>{(agreement.deviceIds || []).length}</TableCell>
                <TableCell>{agreement.maintenancePlanId || '—'}</TableCell>
                {canManage && (
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap">
                      {agreement.status === 'draft' && (
                        <Button
                          size="small"
                          onClick={() => run(
                            activateCommerceAgreement(agreement.agreementId, { signatureComplete: true, depositComplete: true }),
                            'Agreement activated',
                          )}
                        >
                          Activate
                        </Button>
                      )}
                      {['draft', 'active'].includes(agreement.status) && (
                        <Button size="small" onClick={() => setAttach({ agreement, deviceId: '' })}>Add machine</Button>
                      )}
                      {agreementActions(agreement).map((action) => (
                        <Button
                          key={action.action}
                          size="small"
                          color={action.action === 'end' ? 'error' : 'primary'}
                          onClick={() => setChange({ agreement, action, reason: '', until: '' })}
                        >
                          {action.label}
                        </Button>
                      ))}
                    </Stack>
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ pt: 2 }}>
        <Typography variant="h6">Placement statements</Typography>
        {canManage && placements.length > 0 && (
          <Stack direction="row" spacing={1} alignItems="center">
            <TextField size="small" label="Month" value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="YYYY-MM" />
            {placements.map((agreement) => (
              <Button
                key={agreement.agreementId}
                size="small"
                variant="outlined"
                onClick={() => run(createPlacementStatement(agreement.agreementId, period), `Statement for ${period} computed`)}
              >
                Compute {agreement.agreementId.slice(0, 12)}
              </Button>
            ))}
          </Stack>
        )}
      </Stack>
      <Table size="small" data-testid="statements-table">
        <TableHead>
          <TableRow>
            <TableCell>Month</TableCell>
            <TableCell>Agreement</TableCell>
            <TableCell>Status</TableCell>
            <TableCell align="right">Gross</TableCell>
            <TableCell align="right">Royalty</TableCell>
            <TableCell>Exceptions to resolve</TableCell>
            {canManage && <TableCell align="right" />}
          </TableRow>
        </TableHead>
        <TableBody>
          {statements.length === 0 && !loading && (
            <TableRow><TableCell colSpan={canManage ? 7 : 6}>No placement statements.</TableCell></TableRow>
          )}
          {statements.map((statement) => {
            const open = openExceptions(statement)
            return (
              <TableRow key={statement.statementId} data-testid={`statement-row-${statement.statementId}`}>
                <TableCell>{statement.period}</TableCell>
                <TableCell sx={{ fontFamily: 'monospace' }}>{statement.agreementId}</TableCell>
                <TableCell><Chip size="small" label={statement.status === 'closed' ? 'Closed' : 'Draft'} /></TableCell>
                <TableCell align="right">{usd(statement.grossSum)}</TableCell>
                <TableCell align="right">
                  {usd(statement.royalty)}
                  {statement.minimumApplied && <Typography variant="caption" display="block">minimum guarantee</Typography>}
                </TableCell>
                <TableCell>
                  {open.length === 0 ? 'None' : (
                    <Stack spacing={0.5}>
                      {open.map((exception) => (
                        <Stack key={exception.exceptionId} direction="row" spacing={1} alignItems="center">
                          <Typography variant="body2">{exceptionLabel(exception)} · {exception.sessionId}</Typography>
                          {canResolve && statement.status !== 'closed' && (
                            <Button
                              size="small"
                              onClick={() => run(acceptPlacementException(statement.statementId, exception.exceptionId), 'Exception accepted')}
                            >
                              Accept
                            </Button>
                          )}
                        </Stack>
                      ))}
                    </Stack>
                  )}
                </TableCell>
                {canManage && (
                  <TableCell align="right">
                    {statement.status !== 'closed' && (
                      <Button
                        size="small"
                        disabled={open.length > 0}
                        onClick={() => run(closePlacementStatement(statement.statementId), 'Statement closed')}
                      >
                        Close
                      </Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      <AgreementInvoicesPanel agreements={agreements} canManage={canManage} refreshKey={agreements.length} />

      <Dialog open={draftOpen} onClose={() => setDraftOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>New agreement</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Type" value={draft.agreementType} onChange={(e) => setDraft({ ...draft, agreementType: e.target.value })}>
              {AGREEMENT_TYPES.map((type) => <MenuItem key={type.value} value={type.value}>{type.label}</MenuItem>)}
            </TextField>
            <TextField label="Plan" value={draft.planId} onChange={(e) => setDraft({ ...draft, planId: e.target.value })} />
            <Stack direction="row" spacing={2}>
              <TextField type="date" label="Start" InputLabelProps={{ shrink: true }} value={draft.termStart}
                onChange={(e) => setDraft({ ...draft, termStart: e.target.value })} fullWidth />
              <TextField type="date" label="End" InputLabelProps={{ shrink: true }} value={draft.termEnd}
                onChange={(e) => setDraft({ ...draft, termEnd: e.target.value })} fullWidth />
            </Stack>
            <TextField label="Machines (instance ids)" value={draft.deviceIds} onChange={(e) => setDraft({ ...draft, deviceIds: e.target.value })}
              helperText="Separate with commas or spaces. You can add machines later." />
            <TextField label="Maintenance plan" value={draft.maintenancePlanId}
              onChange={(e) => setDraft({ ...draft, maintenancePlanId: e.target.value })}
              helperText="A commercial purchase or placement needs one before it can be activated." />
            <FormControlLabel
              control={<Checkbox checked={draft.paidInFull} onChange={(e) => setDraft({ ...draft, paidInFull: e.target.checked })} />}
              label="Paid in full (the customer holds title)"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDraftOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={submitDraft}>Create draft</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(change)} onClose={() => setChange(null)} fullWidth maxWidth="xs">
        <DialogTitle>{change?.action.label}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2">{change?.agreement.agreementId}</Typography>
            {change?.action.needsUntil && (
              <TextField type="date" label="Grace until" InputLabelProps={{ shrink: true }} value={change.until}
                onChange={(e) => setChange({ ...change, until: e.target.value })} />
            )}
            <TextField label={change?.action.needsReason ? 'Reason (required)' : 'Reason'} value={change?.reason || ''}
              onChange={(e) => setChange({ ...change, reason: e.target.value })} multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setChange(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={Boolean(change?.action.needsReason && !change.reason.trim()) || Boolean(change?.action.needsUntil && !change.until)}
            onClick={submitChange}
          >
            Confirm
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(attach)} onClose={() => setAttach(null)} fullWidth maxWidth="xs">
        <DialogTitle>Add a machine</DialogTitle>
        <DialogContent>
          <TextField sx={{ mt: 1 }} fullWidth label="Instance id" value={attach?.deviceId || ''}
            onChange={(e) => setAttach({ ...attach, deviceId: e.target.value })}
            helperText="A machine already under another agreement is refused." />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAttach(null)}>Cancel</Button>
          <Button variant="contained" disabled={!attach?.deviceId?.trim()} onClick={submitAttach}>Add</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
