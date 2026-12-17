import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import PageScaffold from '../../components/shared/PageScaffold'
import {
  acceptStaffInvitation,
  createStaffInvitation,
  disableStaff,
  enableStaff,
  getMyRoleBindings,
  getOperatorMe,
  grantRoleBinding,
  listRoleBindings,
  listStaffInvitations,
  listVenues,
  resendStaffInvitation,
  revokeRoleBinding,
  revokeStaffInvitation,
  suspendStaff,
} from '../../api/cloud'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities } from '../../auth/rolePermissions'
import { clearStaffInvite } from './staffInvite'
import AccessReviewPanel from './AccessReviewPanel'
import { useVenue } from '../../session/VenueContext'

const ROLE_CATALOG = [
  { id: 'account-owner', label: 'Account Owner', scopeType: 'tenant', floor: 'account-owner', note: 'Covers every venue.' },
  { id: 'billing-admin', label: 'Billing Admin', scopeType: 'tenant', floor: 'account-owner', note: 'Invoices and payment methods for every venue.' },
  { id: 'venue-admin', label: 'Venue Administrator', scopeType: 'site', floor: 'account-owner', note: 'This venue, including inviting its staff.' },
  { id: 'front-desk', label: 'Front Desk', scopeType: 'site', floor: 'venue-admin', note: 'Console only. Cannot start a session.' },
  { id: 'instructor', label: 'Instructor', scopeType: 'site', floor: 'venue-admin', note: 'Cohorts at this venue.' },
  { id: 'operator', label: 'Operator', scopeType: 'site', floor: 'venue-admin', note: 'Also receives a machine sign-in.' },
  { id: 'technician', label: 'Technician', scopeType: 'site', floor: 'venue-admin', note: 'Also receives a machine sign-in.' },
]

const ROLE_LABEL = Object.fromEntries(ROLE_CATALOG.map((role) => [role.id, role.label]))

function rolesForCaller(user) {
  const caps = cloudCapabilities(user)
  if (!caps.venueAdmin && !caps.cloudAdmin) return []
  return ROLE_CATALOG.filter((role) => role.floor === 'venue-admin' || caps.accountOwner || caps.cloudAdmin)
}

function scopeLabel(binding, venues) {
  if (binding.scopeType === 'tenant') return 'All venues'
  if (binding.scopeType === 'site') {
    const venue = venues.find((entry) => entry.venueId === binding.scopeId)
    return venue?.name || binding.scopeId || 'Venue'
  }
  return binding.scopeId || binding.scopeType || ''
}

function expiresLabel(iso) {
  if (!iso) return ''
  const ms = new Date(iso).getTime() - Date.now()
  if (!Number.isFinite(ms)) return ''
  if (ms <= 0) return 'Expired'
  const days = Math.max(1, Math.ceil(ms / 86400000))
  return days === 1 ? 'Expires in 1 day' : `Expires in ${days} days`
}

function groupPeople(bindings) {
  const map = new Map()
  for (const binding of bindings) {
    const key = String(binding.principal || '').trim().toLowerCase()
    if (!key) continue
    if (!map.has(key)) map.set(key, { key, principal: binding.principal, bindings: [] })
    map.get(key).bindings.push(binding)
  }
  return [...map.values()].sort((a, b) => a.principal.localeCompare(b.principal))
}

export function AcceptStaffInvite({ token, onDone }) {
  const { user } = useAuth()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const signedInAs = user?.email || user?.username || 'this account'

  async function accept() {
    setBusy(true)
    setError('')
    const result = await acceptStaffInvitation(token)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    clearStaffInvite()
    setMessage('Invitation accepted. Sign out and sign in again so the new role is on your token.')
  }

  return (
    <PageScaffold
      title="Accept invitation"
      category="Cloud"
      description="This invitation adds a role to the account that is signed in. It works only when that account's email is the one that was invited."
    >
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {message && (
        <Alert severity="success" sx={{ mb: 2 }} data-testid="staff-invite-message">{message}</Alert>
      )}
      <Stack spacing={2} sx={{ maxWidth: 520 }}>
        <Typography>Signed in as {signedInAs}.</Typography>
        {!message && (
          <Button
            variant="contained"
            onClick={accept}
            disabled={busy || !token}
            data-testid="staff-invite-accept"
          >
            {busy ? 'Accepting…' : 'Accept invitation'}
          </Button>
        )}
        {message && (
          <Button variant="outlined" onClick={onDone}>Continue</Button>
        )}
      </Stack>
    </PageScaffold>
  )
}

export default function StaffPage() {
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  const canManage = caps.venueAdmin || caps.cloudAdmin
  const offeredRoles = useMemo(() => rolesForCaller(user), [user])
  const formRef = useRef(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [operatorId, setOperatorId] = useState('')
  const [accountName, setAccountName] = useState('')
  const scope = useVenue()
  // The customer whose staff this is. It differs from the open one when someone else runs the venue.
  const account = scope?.account || null
  const runBy = account?.customerId && scope?.customer && account.customerId !== scope.customer.customerId ? account.name : ''
  const [venues, setVenues] = useState([])
  const [venueId, setVenueId] = useState('')
  const [bindings, setBindings] = useState([])
  const [invitations, setInvitations] = useState([])
  const [suspended, setSuspended] = useState([])
  const [rolesElsewhere, setRolesElsewhere] = useState([])
  const [myBindings, setMyBindings] = useState([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('operator')
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [placeFilter, setPlaceFilter] = useState('')
  const [menu, setMenu] = useState(null)
  const [confirm, setConfirm] = useState(null)

  const selectedRole = offeredRoles.find((entry) => entry.id === role) || offeredRoles[0]
  const everyVenueRole = selectedRole?.scopeType === 'tenant'

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const [operatorRes, venuesRes, bindingsRes, invitesRes, mineRes] = await Promise.all([
      getOperatorMe(),
      listVenues(),
      listRoleBindings(),
      listStaffInvitations(),
      getMyRoleBindings(),
    ])
    if (invitesRes.error && bindingsRes.error && !invitesRes.data && !bindingsRes.data) {
      setError(invitesRes.error || bindingsRes.error)
      setLoading(false)
      return
    }
    const operator = operatorRes.data?.operator
    const nextVenues = venuesRes.data?.venues || []
    setOperatorId(operator?.operatorId || '')
    setAccountName(operator?.name || operator?.operatorId || '')
    setVenues(nextVenues)
    setVenueId((current) => current || nextVenues[0]?.venueId || '')
    if (Array.isArray(bindingsRes.data?.bindings)) setBindings(bindingsRes.data.bindings)
    if (Array.isArray(bindingsRes.data?.suspended)) setSuspended(bindingsRes.data.suspended)
    setRolesElsewhere(bindingsRes.data?.rolesElsewhere || [])
    if (Array.isArray(mineRes.data?.bindings)) setMyBindings(mineRes.data.bindings)
    if (Array.isArray(invitesRes.data?.invitations)) setInvitations(invitesRes.data.invitations)
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  /** Re-reads roles without the page-wide loading state, which would close the access review. */
  async function refreshPeople() {
    const result = await listRoleBindings()
    if (Array.isArray(result.data?.bindings)) setBindings(result.data.bindings)
    if (Array.isArray(result.data?.suspended)) setSuspended(result.data.suspended)
  }

  useEffect(() => {
    if (!offeredRoles.some((entry) => entry.id === role) && offeredRoles[0]) {
      setRole(offeredRoles[0].id)
    }
  }, [offeredRoles, role])

  function scopeFor(nextRole) {
    const entry = offeredRoles.find((item) => item.id === nextRole) || selectedRole
    if (!entry) return null
    if (entry.scopeType === 'tenant') {
      return operatorId ? { scopeType: 'tenant', scopeId: operatorId } : null
    }
    return venueId ? { scopeType: 'site', scopeId: venueId } : null
  }

  const knownPerson = useMemo(() => {
    const key = email.trim().toLowerCase()
    if (!key) return false
    return bindings.some((binding) => String(binding.principal || '').trim().toLowerCase() === key)
  }, [bindings, email])

  async function sendInvitation() {
    const trimmed = email.trim().toLowerCase()
    const scope = scopeFor(role)
    if (!trimmed || !scope) return
    setBusy(true)
    setMessage('')
    setError('')
    const result = await createStaffInvitation({ email: trimmed, role, ...scope })
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    const mailed = result.data?.email?.status === 'sent' || result.data?.email?.status === 'queued'
    setMessage(mailed
      ? `Invitation sent to ${trimmed}`
      : `Invitation saved for ${trimmed}. The email could not be sent.`)
    setEmail('')
    await load()
  }

  async function grantExisting() {
    const trimmed = email.trim()
    const key = trimmed.toLowerCase()
    const existing = bindings.find((binding) => String(binding.principal || '').trim().toLowerCase() === key)
    const principal = existing?.principal || key
    const scope = scopeFor(role)
    if (!trimmed || !scope) return
    setBusy(true)
    setMessage('')
    setError('')
    const result = await grantRoleBinding({ principal, role, ...scope })
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setMessage(`Granted ${ROLE_LABEL[role] || role} to ${principal}.`)
    setEmail('')
    await load()
  }

  async function revokeBinding(binding) {
    if (String(binding.bindingId || '').startsWith('legacy-')) return
    setBusy(true)
    setError('')
    const result = await revokeRoleBinding(binding.bindingId)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setMessage(`Revoked ${ROLE_LABEL[binding.role] || binding.role} from ${binding.principal}`)
    await load()
  }

  async function revokeInvite(invitation) {
    setBusy(true)
    setError('')
    const result = await revokeStaffInvitation(invitation.inviteId)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setMessage(`Revoked the invitation for ${invitation.email}`)
    await load()
  }

  async function resendInvite(invitation) {
    setBusy(true)
    setError('')
    const result = await resendStaffInvitation(invitation.inviteId)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    const mailed = result.data?.email?.status === 'sent' || result.data?.email?.status === 'queued'
    setMessage(mailed
      ? `Invitation sent again to ${invitation.email}. The earlier link no longer works.`
      : `A new invitation is saved for ${invitation.email}. The email could not be sent.`)
    await load()
  }

  async function removePerson(principal, emergency) {
    setBusy(true)
    setError('')
    const result = await disableStaff(principal, { emergency })
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setMessage(emergency
      ? `${principal} was removed and is being blocked on every machine now.`
      : `${principal} was removed.`)
    await load()
  }

  async function suspendPerson(principal) {
    setBusy(true)
    setError('')
    const result = await suspendStaff(principal)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setMessage(`${principal} no longer has access. Their roles are unchanged.`)
    await load()
  }

  async function restorePerson(principal) {
    setBusy(true)
    setError('')
    const result = await enableStaff(principal)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setMessage(`${principal} can sign in again.`)
    await load()
  }

  const pending = invitations.filter((item) => item.status === 'pending')
  const scopeReady = Boolean(scopeFor(role))
  const suspendedSet = useMemo(
    () => new Set(suspended.map((principal) => String(principal).trim().toLowerCase())),
    [suspended],
  )
  const selfKeys = useMemo(() => new Set(
    [user?.email, user?.username, user?.userId].filter(Boolean).map((value) => String(value).trim().toLowerCase()),
  ), [user])
  const activeOwnerCount = useMemo(() => {
    const owners = new Set()
    for (const binding of bindings) {
      if (binding.role !== 'account-owner' || binding.scopeType !== 'tenant') continue
      const key = String(binding.principal || '').trim().toLowerCase()
      if (!binding.suspended && !suspendedSet.has(key)) owners.add(key)
    }
    return owners.size
  }, [bindings, suspendedSet])

  const mySites = useMemo(() => new Set(
    myBindings.filter((binding) => binding.role === 'venue-admin' && binding.scopeType === 'site').map((binding) => binding.scopeId),
  ), [myBindings])

  function rowSignIn(principal) {
    const key = String(principal || '').trim().toLowerCase()
    if (!caps.venueAdmin) return { hidden: true }
    const rows = bindings.filter((binding) => String(binding.principal || '').trim().toLowerCase() === key)
    const suspendedNow = suspendedSet.has(key)
    const self = selfKeys.has(key)
    const exclusive = rows.length > 0 && !rolesElsewhere.includes(key) && rows.every((binding) => binding.scopeType === 'site' && mySites.has(binding.scopeId))
    const allowed = caps.accountOwner || exclusive
    if (suspendedNow) {
      if (!allowed) return { hidden: true }
      return { hidden: false, disabled: false, action: 'restore' }
    }
    if (self) return { hidden: false, disabled: true, reason: 'You cannot suspend your own account', action: 'suspend' }
    if (!allowed) return { hidden: true }
    const isOwner = rows.some((binding) => binding.role === 'account-owner' && binding.scopeType === 'tenant')
    if (isOwner && activeOwnerCount <= 1) {
      return { hidden: false, disabled: true, reason: 'Cannot suspend the last active Account Owner', action: 'suspend' }
    }
    return { hidden: false, disabled: false, action: 'suspend' }
  }

  const people = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return groupPeople(bindings).filter((person) => {
      if (needle && !person.key.includes(needle) && !String(person.principal).toLowerCase().includes(needle)) return false
      return person.bindings.some((binding) => {
        if (roleFilter && binding.role !== roleFilter) return false
        if (placeFilter === 'tenant' && binding.scopeType !== 'tenant') return false
        if (placeFilter && placeFilter !== 'tenant' && binding.scopeId !== placeFilter) return false
        return true
      })
    })
  }, [bindings, placeFilter, query, roleFilter])

  const actionHint = !email.trim()
    ? 'Type an email. Someone who already works here is granted another role. A new email is invited.'
    : knownPerson
      ? 'This person already has a role here. Grant role adds another one.'
      : 'No role here yet. Send invitation emails a single-use link that expires in 7 days.'

  return (
    <PageScaffold
      title="Staff & roles"
      category="Cloud"
      description="Invite a person, or add a role to someone who already has access here. Cloud Administrator and Fleet Administrator are not granted on this page."
    >
      {loading && <CircularProgress size={24} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {message && (
        <Alert severity="info" sx={{ mb: 2 }} data-testid="staff-message">{message}</Alert>
      )}
      {!loading && !canManage && (
        <Alert severity="info" sx={{ mb: 2 }} data-testid="staff-read-only">
          An Account Owner or Venue Administrator invites and changes staff.
        </Alert>
      )}

      {!loading && (
        <Typography sx={{ mb: 2 }} data-testid="staff-customer">
          {runBy
            ? `${scope.venue?.name || 'This venue'} is operated by ${runBy}. These are the staff of ${runBy}.`
            : `Customer: ${account?.name || accountName}`}
        </Typography>
      )}

      {!loading && caps.accountOwner && (
        <AccessReviewPanel
          roleLabel={(id) => ROLE_LABEL[id] || id}
          placeLabel={(item) => scopeLabel(item, venues)}
          onChanged={refreshPeople}
        />
      )}

      {!loading && canManage && (
        <Stack ref={formRef} spacing={1.5} sx={{ mb: 3 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-start' }} useFlexGap flexWrap="wrap">
            <TextField
              label="Email"
              size="small"
              sx={{ minWidth: 260, flex: '1 1 260px' }}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              inputProps={{ 'data-testid': 'staff-principal' }}
            />
            <TextField
              select
              label="Role"
              size="small"
              sx={{ minWidth: 200 }}
              value={selectedRole?.id || ''}
              onChange={(event) => setRole(event.target.value)}
              inputProps={{ 'data-testid': 'staff-role' }}
            >
              {offeredRoles.map((entry) => (
                <MenuItem key={entry.id} value={entry.id}>{entry.label}</MenuItem>
              ))}
            </TextField>
            {everyVenueRole ? (
              <TextField
                label="Where"
                size="small"
                sx={{ minWidth: 240 }}
                value="All venues"
                disabled
                inputProps={{ 'data-testid': 'staff-where' }}
              />
            ) : (
              <TextField
                select
                label="Venue"
                size="small"
                sx={{ minWidth: 240 }}
                value={venueId}
                onChange={(event) => setVenueId(event.target.value)}
                inputProps={{ 'data-testid': 'staff-venue' }}
              >
                {venues.map((venue) => (
                  <MenuItem key={venue.venueId} value={venue.venueId}>
                    {venue.name || venue.venueId}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <Button
              variant="contained"
              onClick={knownPerson ? grantExisting : sendInvitation}
              disabled={busy || !email.trim() || !scopeReady}
              data-testid="staff-assign"
              sx={{ flexShrink: 0, minHeight: 40 }}
            >
              {knownPerson ? 'Grant role' : 'Send invitation'}
            </Button>
          </Stack>
          <Typography variant="body2" color="text.secondary" data-testid="staff-action-hint">
            {selectedRole?.note ? `${selectedRole.note} ` : ''}
            {actionHint}
          </Typography>
        </Stack>
      )}

      {!loading && (
        <Stack spacing={1} sx={{ mb: 3 }} data-testid="staff-pending">
          <Typography variant="subtitle1">Pending invitations ({pending.length})</Typography>
          {pending.length === 0 ? (
            <Typography color="text.secondary">No pending invitations.</Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Email</TableCell>
                  <TableCell>Role</TableCell>
                  <TableCell>Where</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pending.map((invitation) => (
                  <TableRow key={invitation.inviteId}>
                    <TableCell>{invitation.email}</TableCell>
                    <TableCell>{ROLE_LABEL[invitation.role] || invitation.role}</TableCell>
                    <TableCell>{scopeLabel(invitation, venues)}</TableCell>
                    <TableCell>{expiresLabel(invitation.expiresAt)}</TableCell>
                    <TableCell align="right">
                      {canManage && (
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Button
                            size="small"
                            disabled={busy}
                            aria-label={`Resend the invitation for ${invitation.email}`}
                            onClick={() => resendInvite(invitation)}
                          >
                            Resend
                          </Button>
                          <Button
                            size="small"
                            disabled={busy}
                            aria-label={`Revoke the invitation for ${invitation.email}`}
                            onClick={() => revokeInvite(invitation)}
                          >
                            Revoke
                          </Button>
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Stack>
      )}

      {!loading && (
        <Stack spacing={1.5}>
          <Typography variant="subtitle1">People ({people.length})</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} useFlexGap flexWrap="wrap">
            <TextField
              label="Name or email"
              size="small"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              sx={{ minWidth: 220 }}
              inputProps={{ 'data-testid': 'staff-search' }}
            />
            <TextField
              select
              label="Role"
              size="small"
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              sx={{ minWidth: 180 }}
              inputProps={{ 'data-testid': 'staff-filter-role' }}
            >
              <MenuItem value="">All roles</MenuItem>
              {ROLE_CATALOG.map((entry) => (
                <MenuItem key={entry.id} value={entry.id}>{entry.label}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Venue"
              size="small"
              value={placeFilter}
              onChange={(event) => setPlaceFilter(event.target.value)}
              sx={{ minWidth: 220 }}
              inputProps={{ 'data-testid': 'staff-filter-venue' }}
            >
              <MenuItem value="">All places</MenuItem>
              <MenuItem value="tenant">Roles on all venues</MenuItem>
              {venues.map((venue) => (
                <MenuItem key={venue.venueId} value={venue.venueId}>{venue.name || venue.venueId}</MenuItem>
              ))}
            </TextField>
          </Stack>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Person</TableCell>
                <TableCell>Roles</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {people.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3}>
                    <Typography color="text.secondary">
                      {bindings.length === 0 ? 'No staff yet.' : 'No one matches.'}
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {people.map((person) => (
                <TableRow key={person.key} data-testid={`staff-person-${person.key}`}>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                      <span>{person.principal}</span>
                      {suspendedSet.has(person.key) && (
                        <Chip size="small" label="Suspended" variant="outlined" sx={{ color: 'text.secondary' }} />
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                      {person.bindings.map((binding) => {
                        const legacy = String(binding.bindingId || '').startsWith('legacy-')
                        const lastOwner = binding.role === 'account-owner' && binding.scopeType === 'tenant'
                          && activeOwnerCount <= 1 && !binding.suspended && !suspendedSet.has(person.key)
                        const label = `${ROLE_LABEL[binding.role] || binding.role} · ${scopeLabel(binding, venues)}${binding.suspended ? ' · Suspended' : ''}`
                        const chip = (
                          <Chip
                            size="small"
                            label={label}
                            onDelete={!canManage || legacy || lastOwner ? undefined : () => setConfirm({ kind: 'revoke', binding })}
                            sx={suspendedSet.has(person.key) ? { opacity: 0.55 } : undefined}
                          />
                        )
                        if (!lastOwner) return <span key={binding.bindingId}>{chip}</span>
                        return (
                          <Tooltip key={binding.bindingId} title="There must be at least one active Account Owner.">
                            <span>{chip}</span>
                          </Tooltip>
                        )
                      })}
                    </Stack>
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={0.5} justifyContent="flex-end" alignItems="center">
                      {canManage && (
                        <Button
                          size="small"
                          disabled={busy}
                          onClick={() => {
                            setEmail(person.principal)
                            formRef.current?.scrollIntoView({ block: 'start' })
                          }}
                        >
                          Add role
                        </Button>
                      )}
                      {!rowSignIn(person.principal).hidden && (
                        <IconButton
                          size="small"
                          aria-label={`Actions for ${person.principal}`}
                          disabled={busy}
                          onClick={(event) => setMenu({ principal: person.principal, anchor: event.currentTarget })}
                        >
                          <MoreVertIcon fontSize="small" />
                        </IconButton>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Stack>
      )}

      <Menu
        anchorEl={menu?.anchor || null}
        open={Boolean(menu)}
        onClose={() => setMenu(null)}
      >
        {menu && (() => {
          const state = rowSignIn(menu.principal)
          if (state.hidden) return null
          const item = (
            <MenuItem
              key="sign-in"
              disabled={state.disabled}
              onClick={() => {
                const principal = menu.principal
                const action = state.action
                setMenu(null)
                if (principal && !state.disabled) setConfirm({ kind: action, principal })
              }}
            >
              {state.action === 'restore' ? 'Restore sign-in' : 'Suspend sign-in'}
            </MenuItem>
          )
          const items = [item]
          if (caps.accountOwner) {
            items.push(
              <MenuItem
                key="remove"
                disabled={state.disabled}
                sx={{ color: 'error.main' }}
                onClick={() => {
                  const principal = menu.principal
                  setMenu(null)
                  setConfirm({ kind: 'remove', principal, emergency: false })
                }}
              >
                Remove from staff
              </MenuItem>,
            )
          }
          if (!state.reason) return items
          return items.map((entry) => (
            <Tooltip key={entry.key} title={state.reason}>
              <span>{entry}</span>
            </Tooltip>
          ))
        })()}
      </Menu>

      <Dialog open={Boolean(confirm)} onClose={() => setConfirm(null)}>
        <DialogTitle>
          {confirm?.kind === 'suspend'
            ? `Suspend sign-in for ${confirm.principal}?`
            : confirm?.kind === 'restore'
              ? `Restore sign-in for ${confirm.principal}?`
              : confirm?.kind === 'remove'
                ? `Remove ${confirm.principal} from the staff?`
                : 'Revoke role'}
        </DialogTitle>
        <DialogContent>
          <Typography>
            {confirm?.kind === 'suspend'
              ? 'They lose access right away, in the console and on the machines. If they also work for another customer, they can still sign in there. Their roles are kept, and you can restore access at any time.'
              : confirm?.kind === 'restore'
                ? 'They will regain console and machine access for their assigned roles.'
                : confirm?.kind === 'remove'
                  ? 'They lose every role here, in the console and on the machines. To bring them back, send a new invitation.'
                  : `Revoke ${ROLE_LABEL[confirm?.binding?.role] || confirm?.binding?.role || 'this role'} from ${confirm?.binding?.principal || 'this person'}?`}
          </Typography>
          {confirm?.kind === 'remove' && (
            <FormControlLabel
              sx={{ mt: 2, alignItems: 'flex-start' }}
              control={(
                <Checkbox
                  checked={confirm.emergency}
                  onChange={(event) => setConfirm((current) => ({ ...current, emergency: event.target.checked }))}
                  inputProps={{ 'data-testid': 'staff-remove-emergency' }}
                />
              )}
              label="Emergency: block them on every machine right away. Without this, someone already signed in at a machine can keep using it for up to 1 hour."
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>Cancel</Button>
          <Button
            color={confirm?.kind === 'suspend' || confirm?.kind === 'remove' ? 'error' : 'primary'}
            variant="contained"
            disabled={busy}
            onClick={() => {
              const next = confirm
              setConfirm(null)
              if (next?.kind === 'suspend') suspendPerson(next.principal)
              if (next?.kind === 'restore') restorePerson(next.principal)
              if (next?.kind === 'remove') removePerson(next.principal, next.emergency)
              if (next?.kind === 'revoke') revokeBinding(next.binding)
            }}
          >
            {{ suspend: 'Suspend sign-in', restore: 'Restore sign-in', remove: 'Remove' }[confirm?.kind] || 'Revoke'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageScaffold>
  )
}
