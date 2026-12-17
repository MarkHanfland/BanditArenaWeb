import React, { useState } from 'react'
import { Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, TextField, Typography } from '@mui/material'
import { changedFields, looksLikeEmail } from './accountsDirectory'
import { CustomerField, TimeZoneField, VenueTypeField } from './fields'

const START = {
  customer: (row) => ({ name: row.name || '', billingEmail: row.billingEmail || '', notes: row.notes || '' }),
  venue: (row) => ({
    name: row.name || '', formattedAddress: row.formattedAddress || '', timezone: row.timezone || '', ownerCustomerId: row.ownerCustomerId || '', published: row.published !== false,
  }),
}
/** Fields an edit may empty. */
const CLEARABLE = ['billingEmail', 'notes', 'formattedAddress']

/**
 * Edits a customer, or adds or edits a venue. `record` is null for a new venue, which belongs to `customer`.
 * A venue is run by its own customer unless another one is chosen here.
 */
export default function RecordDialog({ kind, record = null, customer = null, customers = [], customersUnavailable = false, onClose, onSave }) {
  const adding = !record
  const [before] = useState(() => START[kind](record || {
    timezone: customer?.account?.timezone || customer?.venues?.[0]?.timezone, ownerCustomerId: customer?.customerId,
  }))
  const [form, setForm] = useState(before)
  const [policyProfile, setPolicyProfile] = useState('booking')
  const [operatedBy, setOperatedBy] = useState(customer?.customerId || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (field) => (value) => setForm((current) => ({ ...current, [field]: value?.target ? value.target.value : value }))

  const emailWrong = kind === 'customer' && Boolean(form.billingEmail.trim()) && !looksLikeEmail(form.billingEmail)
  const ownerMissing = kind === 'venue' && (adding ? !operatedBy : !form.ownerCustomerId && Boolean(before.ownerCustomerId))
  const changes = adding ? form : changedFields(before, form)
  const ready = form.name.trim() && !emailWrong && !ownerMissing && Object.keys(changes).length > 0

  const save = async () => {
    setBusy(true)
    setError('')
    const body = {}
    for (const [key, raw] of Object.entries(changes)) {
      const value = typeof raw === 'string' ? raw.trim() : raw
      if (value !== '') body[key] = value
      else if (!adding && CLEARABLE.includes(key)) body[key] = null
    }
    const failed = await onSave(adding ? { ...body, policyProfile } : body, { operatedBy })
    setBusy(false)
    if (failed) setError(failed)
  }

  const title = adding ? `Add a venue to ${customer.name}` : `Edit ${record.name || kind}`
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="xs" fullWidth data-testid="accounts-record-dialog">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {record?.operatedBy ? <Typography color="text.secondary">Operated by {record.operatedBy}</Typography> : null}
          <TextField label="Name" required autoFocus value={form.name} onChange={set('name')} inputProps={{ 'data-testid': 'accounts-edit-name' }} />
          {kind === 'customer' ? (
            <>
              <TextField
                label="Billing email" type="email" value={form.billingEmail} onChange={set('billingEmail')}
                error={emailWrong} helperText={emailWrong ? 'Enter a full email address.' : ''}
              />
              <TextField label="Notes" multiline minRows={2} value={form.notes} onChange={set('notes')} />
            </>
          ) : null}
          {kind === 'venue' ? (
            <>
              {adding ? null : (
                <CustomerField
                  customers={customers} value={form.ownerCustomerId} onChange={set('ownerCustomerId')}
                  disabled={customersUnavailable}
                  helperText={customersUnavailable ? 'The customer list could not be loaded.' : (form.ownerCustomerId ? '' : 'No customer assigned')}
                  testId="accounts-owner-customer"
                />
              )}
              {adding ? <VenueTypeField value={policyProfile} onChange={setPolicyProfile} testId="accounts-venue-type" /> : null}
              <TextField label="Address" value={form.formattedAddress} onChange={set('formattedAddress')} />
            </>
          ) : null}
          {kind !== 'customer' ? <TimeZoneField value={form.timezone} onChange={set('timezone')} testId="accounts-edit-timezone" /> : null}
          {kind === 'venue' ? (
            <FormControlLabel
              control={(
                <Checkbox checked={form.published} onChange={(event) => set('published')(event.target.checked)} inputProps={{ 'data-testid': 'accounts-public-booking' }} />
              )}
              label="Public booking"
            />
          ) : null}
          {adding ? (
            <CustomerField
              customers={customers} value={operatedBy} onChange={setOperatedBy} label="Operated by" required disabled={customersUnavailable}
              helperText={operatedBy === customer.customerId
                ? 'Change this only when another customer runs the venue.'
                : 'Staff of this customer run the venue, and its bookings are kept with theirs. This cannot be changed later.'}
              testId="accounts-operated-by"
            />
          ) : null}
          {error ? <Alert severity="error">{error}</Alert> : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={!ready || busy} data-testid="accounts-save">{adding ? 'Add' : 'Save'}</Button>
      </DialogActions>
    </Dialog>
  )
}
