import React, { useState } from 'react'
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Step, StepLabel, Stepper, TextField, Typography, useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { createCustomer, createOperator, createStaffInvitation, createVenue } from '../../../api/cloud'
import { looksLikeEmail } from './accountsDirectory'
import { TimeZoneField, VenueTypeField } from './fields'
import { setUpCustomer } from './setUpCustomer'

const API = { createCustomer, createOperator, createStaffInvitation, createVenue }
const STEPS = [
  { key: 'customer', label: 'Customer' },
  { key: 'venue', label: 'First venue' },
  { key: 'invitation', label: 'Account Owner' },
]
/** The account is made between the first two steps. Nobody fills it in. */
const FAILED = {
  customer: { step: 0, text: 'The customer was not created.' },
  account: { step: 1, text: 'The customer was created, but its setup stopped before the venue.' },
  venue: { step: 1, text: 'The venue was not created.' },
  invitation: { step: 2, text: 'The invitation was not sent.' },
}

function localZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    return ''
  }
}

/** FR-SW-UI-022: a new customer is ready to open when this is done. Nothing is created before the last step. */
export default function NewCustomerDialog({ customers, onClose, onDone }) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'))
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    customerName: '', billingEmail: '', timezone: localZone(), venueName: '', address: '', policyProfile: 'booking', ownerEmail: '',
  })
  const [done, setDone] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (field) => (value) => setForm((current) => ({ ...current, [field]: value?.target ? value.target.value : value }))

  const started = Boolean(done.customer)
  const locked = Boolean(done[STEPS[step].key])
  const name = form.customerName.trim()
  const sameName = !started && Boolean(name) && customers.some((customer) => (customer.name || '').trim().toLowerCase() === name.toLowerCase())
  const emailWrong = Boolean(form.billingEmail.trim()) && !looksLikeEmail(form.billingEmail)
  const ownerWrong = Boolean(form.ownerEmail.trim()) && !looksLikeEmail(form.ownerEmail)
  const complete = [
    Boolean(name) && !sameName && !emailWrong,
    Boolean(form.venueName.trim() && form.timezone),
    !ownerWrong,
  ][step]

  const create = async () => {
    setBusy(true)
    setError('')
    const result = await setUpCustomer(form, API, done)
    setBusy(false)
    setDone(result.done)
    if (!result.failed) {
      onDone(result.done)
      return
    }
    const made = ['customer', 'venue'].filter((key) => result.done[key])
    setStep(FAILED[result.failed].step)
    setError([
      FAILED[result.failed].text,
      result.error,
      made.length ? `Already created: ${made.join(', ')}. Continuing does not create ${made.length === 1 ? 'it' : 'them'} again.` : '',
    ].filter(Boolean).join(' '))
  }

  const close = () => (started ? onDone(done, { unfinished: true }) : onClose())
  return (
    <Dialog
      open
      onClose={busy ? undefined : (_event, reason) => { if (reason !== 'backdropClick') close() }}
      maxWidth="sm"
      fullWidth
      fullScreen={fullScreen}
      data-testid="accounts-new-dialog"
    >
      <DialogTitle>New customer</DialogTitle>
      <DialogContent>
        <Stepper activeStep={step} alternativeLabel sx={{ mb: 3, mt: 1 }}>
          {STEPS.map(({ key, label }) => <Step key={key}><StepLabel>{label}</StepLabel></Step>)}
        </Stepper>
        <Stack spacing={2}>
          {error ? <Alert severity="error" data-testid="accounts-new-error">{error}</Alert> : null}
          {locked ? <Alert severity="success">This step is done.</Alert> : null}
          {step === 0 ? (
            <>
              <Typography color="text.secondary">The customer buys from Bandit and owns its venues. Its staff and bookings are kept apart from every other customer.</Typography>
              <TextField
                label="Customer name" required disabled={locked} value={form.customerName} onChange={set('customerName')} error={sameName}
                helperText={sameName ? 'A customer with this name exists. Open it in the list to add a venue.' : ''}
                inputProps={{ 'data-testid': 'accounts-new-customer' }}
              />
              <TextField
                label="Billing email" type="email" disabled={locked} value={form.billingEmail} onChange={set('billingEmail')}
                error={emailWrong} helperText={emailWrong ? 'Enter a full email address.' : 'Optional'}
              />
            </>
          ) : null}
          {step === 1 ? (
            <>
              <TextField label="Venue name" required disabled={locked} value={form.venueName} onChange={set('venueName')} inputProps={{ 'data-testid': 'accounts-new-venue' }} />
              <VenueTypeField value={form.policyProfile} onChange={set('policyProfile')} disabled={locked} testId="accounts-new-venue-type" />
              <TextField label="Address" disabled={locked} value={form.address} onChange={set('address')} helperText="Optional" />
              <TimeZoneField value={form.timezone} onChange={set('timezone')} disabled={locked} testId="accounts-new-timezone" />
              <Typography variant="body2" color="text.secondary">Hours and prices are set later in Venue Settings.</Typography>
            </>
          ) : null}
          {step === 2 ? (
            <>
              <Typography color="text.secondary">The Account Owner invites the other staff and sets up the venue.</Typography>
              <TextField
                label="Account Owner email" type="email" value={form.ownerEmail} onChange={set('ownerEmail')} error={ownerWrong}
                helperText={ownerWrong ? 'Enter a full email address.' : 'Leave empty to invite them later from Staff & roles.'}
                inputProps={{ 'data-testid': 'accounts-new-owner' }}
              />
            </>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>{started ? 'Finish later' : 'Cancel'}</Button>
        <Button onClick={() => setStep(step - 1)} disabled={busy || step === 0}>Back</Button>
        {step < STEPS.length - 1 ? (
          <Button variant="contained" onClick={() => { setError(''); setStep(step + 1) }} disabled={!complete} data-testid="accounts-new-next">Next</Button>
        ) : (
          <Button variant="contained" onClick={create} disabled={!complete || busy} data-testid="accounts-new-create">
            {busy ? 'Creating…' : started ? 'Continue' : 'Create customer'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
