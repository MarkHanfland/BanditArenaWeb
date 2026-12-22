import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Box, Button, CircularProgress, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import PageScaffold from '../../components/shared/PageScaffold'
import {
  createOperator, createVenue, deactivateCustomer, deactivateVenue, getAccessReviewCompletion, listCustomers, listOperators,
  patchCustomer, patchVenue,
} from '../../api/cloud'
import { useVenue } from '../../session/VenueContext'
import { buildDirectory, filterCustomers, isOpen } from './accounts/accountsDirectory'
import CustomerCard from './accounts/CustomerCard'
import DeactivateDialog from './accounts/DeactivateDialog'
import ImpersonateDialog from './accounts/ImpersonateDialog'
import NewCustomerDialog from './accounts/NewCustomerDialog'
import PublicEnrollment from './accounts/PublicEnrollment'
import RecordDialog from './accounts/RecordDialog'

const DEACTIVATE = {
  customers: (target) => deactivateCustomer(target.id),
  venues: (target) => deactivateVenue(target.id, { tenant: target.tenant }),
}
const REACTIVATE = {
  customers: (target) => patchCustomer(target.id, { status: 'active' }),
  venues: (target) => patchVenue(target.id, { status: 'active' }, { tenant: target.tenant }),
}

const START = { operators: [], customers: [], reviews: new Map(), operatorsError: '', customersError: '' }
const STATUSES = [['active', 'Active'], ['deactivated', 'Deactivated'], ['all', 'All']]

/** FR-SW-UI-022 / FR-SW-SVC-003: every customer with its venues and staff, for a Cloud Administrator. */
export default function AccountsPage() {
  const scope = useVenue()
  const [loading, setLoading] = useState(true)
  const [lists, setLists] = useState(START)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('active')
  const [openId, setOpenId] = useState('')
  const [message, setMessage] = useState(null)
  const [editing, setEditing] = useState(null)
  const [closing, setClosing] = useState(null)
  const [impersonating, setImpersonating] = useState(null)
  const [creating, setCreating] = useState(false)
  // Accounts made here, so a second try at adding a venue does not make another one.
  const madeAccounts = useRef(new Map())

  const load = useCallback(async () => {
    // Asked from the administrator's own account, so the list is the same whichever customer is open.
    const [operators, customers, reviews] = await Promise.all([listOperators({ tenant: null }), listCustomers(), getAccessReviewCompletion()])
    setLists((current) => ({
      // A list that could not be read again keeps what is on screen, and the page says so.
      operators: operators.data?.operators || current.operators,
      customers: customers.data?.customers || current.customers,
      reviews: new Map((reviews.data?.tenants || []).map((row) => [row.tenantId, row])),
      operatorsError: operators.error || '',
      customersError: customers.error || '',
    }))
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  /** Shows the result, and reads both this page and the header again. */
  const finish = (text, severity = 'success') => {
    setMessage({ text, severity })
    return Promise.all([load(), scope?.refresh?.()])
  }

  const directory = useMemo(() => buildDirectory(lists), [lists])
  const shown = useMemo(() => filterCustomers(directory, { query, status }), [directory, query, status])

  const openScreen = async (screen, customerId, venueId = '') => {
    const failed = await scope?.switchTo({ customerId, venueId })
    if (failed) setMessage({ text: failed, severity: 'error' })
    // The menu follows the venue that was just opened, so let it settle first.
    else window.setTimeout(() => window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: screen })), 0)
  }

  /** Staff of a venue come with the customer's own account, so open a venue that is in it. */
  const openStaff = (customer) => {
    const venue = customer.venues.find((row) => isOpen(row) && row.operatorId === customer.account?.operatorId)
    return openScreen('staff', customer.customerId, venue?.venueId)
  }

  /** The operator account of a customer. One that has none yet gets it with its first venue. */
  const accountFor = async (customerId, timezone) => {
    const row = directory.find((customer) => customer.customerId === customerId)
    const known = row?.account?.operatorId || madeAccounts.current.get(customerId)
    if (known) return { operatorId: known }
    const made = await createOperator({ name: row.name, customerId, ...(timezone ? { timezone } : {}) })
    if (made.error) return { error: made.error }
    madeAccounts.current.set(customerId, made.data.operator.operatorId)
    return { operatorId: made.data.operator.operatorId }
  }

  const save = async (body, { operatedBy } = {}) => {
    const { kind, record, customer } = editing
    let result
    if (kind === 'customer') result = await patchCustomer(record.customerId, body)
    else if (record) result = await patchVenue(record.venueId, body, { tenant: record.operatorId })
    else {
      const account = await accountFor(operatedBy, body.timezone)
      result = account.error ? account : await createVenue(body, { tenant: account.operatorId })
    }
    if (result.error) return result.error
    setEditing(null)
    const name = body.name || record?.name
    finish(record ? `Saved ${name}.` : `Added ${name} to ${customer.name}.`)
    return ''
  }

  const deactivate = async (target) => {
    const result = await DEACTIVATE[target.kind](target)
    if (result.error) return result.error
    setClosing(null)
    finish(`Deactivated ${target.name}.`)
    return ''
  }

  const reactivate = async (target) => {
    const result = await REACTIVATE[target.kind](target)
    if (result.error) setMessage({ text: result.error, severity: 'error' })
    else finish(`Reactivated ${target.name}.${target.kind === 'customers' ? ' Its staff and machines have access again.' : ''}`)
  }

  const customerDone = (done, { unfinished = false } = {}) => {
    setCreating(false)
    setQuery('')
    setStatus('active')
    if (done.customer) setOpenId(done.customer.customerId)
    if (unfinished) {
      finish('The setup is not finished. What was created is listed here, and you can add the rest from the customer.', 'warning')
      return
    }
    const { invitation } = done
    let invited = ' Invite an Account Owner from Manage staff.'
    if (invitation) {
      invited = invitation.mailed
        ? ` An invitation was sent to ${invitation.email}.`
        : ` The invitation for ${invitation.email} was saved, but the email could not be sent.`
    }
    finish(`Created ${done.customer.name || 'the customer'}.${invited}`, invitation && !invitation.mailed ? 'warning' : 'success')
  }

  const failed = (lists.operatorsError || lists.customersError) && !directory.length
  return (
    <PageScaffold
      title="Customers & Venues"
      description="Every customer with its venues and staff. Changes here do not change the customer in the top bar. Open in Console does."
      actions={(
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreating(true)} disabled={loading} data-testid="accounts-new" sx={{ minHeight: 44 }}>
          New customer
        </Button>
      )}
    >
      <Stack spacing={2}>
        {message ? (
          <Alert severity={message.severity} onClose={() => setMessage(null)} data-testid="accounts-message">{message.text}</Alert>
        ) : null}
        {lists.operatorsError ? (
          <Alert severity="error" data-testid="accounts-list-error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>
            The venues and staff could not be loaded. {lists.operatorsError}
          </Alert>
        ) : null}
        {lists.customersError ? (
          <Alert severity="warning" data-testid="accounts-customers-error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>
            The customer details could not be loaded. {lists.customersError}
          </Alert>
        ) : null}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }}>
          <TextField
            label="Search customers and venues"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            inputProps={{ 'data-testid': 'accounts-search' }}
            sx={{ flex: 1, maxWidth: { sm: 520 } }}
          />
          <ToggleButtonGroup exclusive value={status} onChange={(_event, next) => next && setStatus(next)} aria-label="Status">
            {STATUSES.map(([value, label]) => (
              <ToggleButton key={value} value={value} data-testid={`accounts-status-${value}`} sx={{ minHeight: 44, textTransform: 'none' }}>{label}</ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Stack>
        {loading ? <CircularProgress size={24} aria-label="Loading customers" /> : null}
        {!loading && !failed && !shown.length ? (
          <Typography color="text.secondary">{query || status !== 'active' ? 'No customer matches.' : 'No customers yet.'}</Typography>
        ) : null}
        <Box>
          {shown.map((customer) => (
            <CustomerCard
              key={customer.customerId}
              customer={customer}
              review={lists.reviews.get(customer.account?.operatorId)}
              own={Boolean(customer.account) && customer.account.operatorId === scope?.homeOperatorId}
              expanded={openId === customer.customerId}
              onToggle={() => setOpenId(openId === customer.customerId ? '' : customer.customerId)}
              onOpen={(customerId, venueId) => openScreen('venue', customerId, venueId)}
              onOpenStaff={openStaff}
              onEdit={(kind, record, parent = null) => setEditing({ kind, record, customer: parent })}
              onAddVenue={(parent) => setEditing({ kind: 'venue', record: null, customer: parent })}
              onDeactivate={setClosing}
              onReactivate={reactivate}
              onImpersonate={setImpersonating}
            />
          ))}
        </Box>
        <PublicEnrollment />
      </Stack>

      {editing ? (
        <RecordDialog
          {...editing}
          customers={lists.customers}
          customersUnavailable={Boolean(lists.customersError) && !lists.customers.length}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      ) : null}
      {impersonating ? (
        <ImpersonateDialog
          customer={impersonating}
          onClose={() => setImpersonating(null)}
          onStarted={(customer) => {
            setImpersonating(null)
            openScreen('venue', customer.customerId)
          }}
        />
      ) : null}
      {closing ? <DeactivateDialog target={closing} onClose={() => setClosing(null)} onConfirm={deactivate} /> : null}
      {creating ? <NewCustomerDialog customers={lists.customers} onClose={() => setCreating(false)} onDone={customerDone} /> : null}
    </PageScaffold>
  )
}
