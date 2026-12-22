import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack,
  Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { useAuth } from '../../auth/useAuth'
import { cloudCapabilities, extractGroupsFromUser } from '../../auth/rolePermissions'
import {
  acceptOrganizationMembership, createOrganization, endOrganizationMember, getOrganization, getOrganizationMembership,
  getOrganizationRollup, grantOrganizationAdmin, leaveOrganization, listMemberAgreements, listMemberCohorts, listMemberInvoices,
  listMemberPlayers, listMemberStatements, listOrganizations,
  proposeOrganizationMember, revokeOrganizationAdmin, setMemberCohortTrainees, setOrganizationPlayerData,
} from '../../api/cloud'
import { RosterEditor } from './CohortManager'
import { canManageRosters, memberBillingRows, memberStatusLabel, rollupRows, rosterPlayers } from './organizations'

const BUTTON = { minHeight: 44 }

/** The open customer's side: an invitation to accept, leaving, and sharing Player data. */
function MembershipPanel() {
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    const res = await getOrganizationMembership()
    setError(res.error || '')
    setState(res.data || {})
  }, [])
  useEffect(() => { load() }, [load])
  const run = async (fn) => {
    setBusy(true)
    const res = await fn()
    setBusy(false)
    if (res.error) setError(res.error)
    else await load()
  }
  if (state === null) return <CircularProgress size={24} aria-label="Loading" />
  const org = state.organization
  return (
    <Stack spacing={1.5} data-testid="org-membership">
      <Typography variant="h6">Your organization</Typography>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {org ? (
        <>
          <Typography>This customer belongs to <strong>{org.name}</strong>. Its Organization Admins see your roll-up figures, agreements, invoices and placement statements.</Typography>
          <FormControlLabel
            control={(
              <Switch
                checked={state.playerDataGranted === true} disabled={busy}
                onChange={(event) => run(() => setOrganizationPlayerData(event.target.checked))}
                inputProps={{ 'data-testid': 'org-player-data' }}
              />
            )}
            label="Share Player names and cohort rosters with the organization"
          />
          <Box>
            <Button color="error" variant="outlined" disabled={busy} onClick={() => run(() => leaveOrganization(org.orgId))} data-testid="org-leave" sx={BUTTON}>
              Leave {org.name}
            </Button>
          </Box>
        </>
      ) : (
        <Typography color="text.secondary">This customer does not belong to an organization.</Typography>
      )}
      {(state.proposals || []).map((proposal) => (
        <Alert
          key={proposal.orgId} severity="info" data-testid={`org-proposal-${proposal.orgId}`}
          action={(
            <Button color="inherit" disabled={busy || Boolean(org)} onClick={() => run(() => acceptOrganizationMembership(proposal.orgId))} sx={BUTTON}>
              Join
            </Button>
          )}
        >
          Bandit has proposed that this customer join {proposal.name}.{org ? ' Leave your current organization first.' : ''}
        </Alert>
      ))}
    </Stack>
  )
}

function RosterDialog({ org, member, cohort, players, onClose, onSaved }) {
  const [chosen, setChosen] = useState(cohort.traineeUserIds || [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    setBusy(true)
    const res = await setMemberCohortTrainees(org.orgId, member.tenantId, cohort.cohortId, chosen)
    setBusy(false)
    if (res.error) setError(res.error)
    else onSaved()
  }
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" data-testid="org-roster-dialog">
      <DialogTitle>{cohort.name || cohort.cohortId} · {member.name}</DialogTitle>
      <DialogContent>
        {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
        <RosterEditor players={rosterPlayers(players, cohort.venueId)} chosen={chosen} onChange={setChosen} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy} sx={BUTTON}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy} data-testid="org-roster-save" sx={BUTTON}>Save roster</Button>
      </DialogActions>
    </Dialog>
  )
}

/** A member customer's cohort rosters, which the organization may set when the customer shares Player data. */
function MemberCohorts({ org, member }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const load = useCallback(async () => {
    const [cohorts, players] = await Promise.all([listMemberCohorts(org.orgId, member.tenantId), listMemberPlayers(org.orgId, member.tenantId)])
    setError(cohorts.error || players.error || '')
    setData({ cohorts: cohorts.data?.cohorts || [], players: players.data?.players || [] })
  }, [org.orgId, member.tenantId])
  useEffect(() => { load() }, [load])
  if (data === null) return <CircularProgress size={20} aria-label="Loading cohorts" />
  return (
    <Stack spacing={1} data-testid={`org-cohorts-${member.tenantId}`}>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {!data.cohorts.length && !error ? <Typography variant="body2" color="text.secondary">No cohorts yet.</Typography> : null}
      {data.cohorts.map((cohort) => (
        <Stack key={cohort.cohortId} direction="row" spacing={1} alignItems="center" justifyContent="space-between">
          <Typography>{cohort.name || cohort.cohortId} · {(cohort.traineeUserIds || []).length} trainees</Typography>
          <Button onClick={() => setEditing(cohort)} data-testid={`org-roster-${cohort.cohortId}`} sx={BUTTON}>Edit roster</Button>
        </Stack>
      ))}
      {editing ? (
        <RosterDialog
          org={org} member={member} cohort={editing} players={data.players}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }}
        />
      ) : null}
    </Stack>
  )
}

function BillingTable({ title, columns, rows, empty, testId }) {
  return (
    <Box>
      <Typography variant="subtitle2">{title}</Typography>
      {rows.length ? (
        <Table size="small" data-testid={testId}>
          <TableHead>
            <TableRow>{columns.map(([, label, align]) => <TableCell key={label} align={align}>{label}</TableCell>)}</TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.key}>
                {columns.map(([field, label, align]) => <TableCell key={label} align={align}>{row[field]}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <Typography variant="body2" color="text.secondary">{empty}</Typography>}
    </Box>
  )
}

/** G-94: a member customer's agreements, invoices and placement statements, read-only; each read is audited in the member. */
function MemberBilling({ orgId, member }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    Promise.all([
      listMemberAgreements(orgId, member.tenantId),
      listMemberInvoices(orgId, member.tenantId),
      listMemberStatements(orgId, member.tenantId),
    ]).then(([a, i, s]) => {
      if (!live) return
      setError(a.error || i.error || s.error || '')
      setRows(memberBillingRows({ agreements: a.data?.agreements, invoices: i.data?.invoices, statements: s.data?.statements }))
    })
    return () => { live = false }
  }, [orgId, member.tenantId])
  if (rows === null) return <CircularProgress size={20} aria-label="Loading billing" />
  return (
    <Stack spacing={1.5} data-testid={`org-billing-${member.tenantId}`}>
      {error ? <Alert severity="error">{error}</Alert> : null}
      <BillingTable
        title="Agreements" testId="org-billing-agreements" rows={rows.agreements} empty="No agreements."
        columns={[['type', 'Type'], ['status', 'Status'], ['term', 'Term'], ['machines', 'Machines', 'right']]}
      />
      <BillingTable
        title="Invoices" testId="org-billing-invoices" rows={rows.invoices} empty="No invoices."
        columns={[['id', 'Invoice'], ['date', 'Date'], ['status', 'Status'], ['total', 'Total', 'right']]}
      />
      <BillingTable
        title="Placement statements" testId="org-billing-statements" rows={rows.statements} empty="No placement statements."
        columns={[['period', 'Period'], ['status', 'Status'], ['gross', 'Gross', 'right'], ['royalty', 'Royalty', 'right']]}
      />
    </Stack>
  )
}

function OrganizationDetail({ orgId, cloudAdmin }) {
  const [detail, setDetail] = useState(null)
  const [rollup, setRollup] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [tenantId, setTenantId] = useState('')
  const [principal, setPrincipal] = useState('')
  const [openMember, setOpenMember] = useState('')
  const [billingMember, setBillingMember] = useState('')

  const load = useCallback(async () => {
    const [d, r] = await Promise.all([getOrganization(orgId), getOrganizationRollup(orgId)])
    setError(d.error || r.error || '')
    setDetail(d.data || null)
    setRollup(r.data || null)
  }, [orgId])
  useEffect(() => { load() }, [load])

  const run = async (fn, after) => {
    setBusy(true)
    const res = await fn()
    setBusy(false)
    if (res.error) {
      setError(res.error)
      return
    }
    after?.()
    await load()
  }

  if (!detail && !error) return <CircularProgress size={24} aria-label="Loading organization" />
  const members = detail?.members || []
  const rows = rollupRows(rollup)
  return (
    <Stack spacing={2} data-testid={`org-detail-${orgId}`}>
      {error ? <Alert severity="error">{error}</Alert> : null}

      <Typography variant="h6">Last 30 days</Typography>
      {rows.length ? (
        <Table size="small" data-testid="org-rollup">
          <TableHead>
            <TableRow>
              <TableCell>Customer</TableCell>
              <TableCell align="right">Sessions</TableCell>
              <TableCell align="right">Reservations</TableCell>
              <TableCell align="right">Session revenue</TableCell>
              <TableCell align="right">Active agreements</TableCell>
              <TableCell align="right">Invoiced</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.key} sx={row.total ? { '& td': { fontWeight: 700 } } : undefined}>
                <TableCell>{row.name}</TableCell>
                <TableCell align="right">{row.sessions}</TableCell>
                <TableCell align="right">{row.reservations}</TableCell>
                <TableCell align="right">{row.grossRevenue}</TableCell>
                <TableCell align="right">{row.activeAgreements}</TableCell>
                <TableCell align="right">{row.invoicedAmount}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : <Typography color="text.secondary">No member customers yet.</Typography>}

      <Typography variant="h6">Member customers</Typography>
      {members.map((member) => (
        <Box key={member.tenantId} sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }} data-testid={`org-member-${member.tenantId}`}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} justifyContent="space-between">
            <Box>
              <Typography fontWeight={600}>
                {member.name}
                <Chip size="small" label={memberStatusLabel(member.status)} sx={{ ml: 1 }} color={member.status === 'active' ? 'success' : 'default'} />
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {member.playerDataGranted ? 'Shares Player data' : 'Does not share Player data'}
              </Typography>
            </Box>
            <Stack direction="row" spacing={1}>
              {canManageRosters(member) ? (
                <Button onClick={() => setOpenMember(openMember === member.tenantId ? '' : member.tenantId)} sx={BUTTON}>
                  {openMember === member.tenantId ? 'Hide cohorts' : 'Cohorts'}
                </Button>
              ) : null}
              {member.status === 'active' ? (
                <Button
                  onClick={() => setBillingMember(billingMember === member.tenantId ? '' : member.tenantId)}
                  data-testid={`org-billing-toggle-${member.tenantId}`} sx={BUTTON}
                >
                  {billingMember === member.tenantId ? 'Hide billing' : 'Billing'}
                </Button>
              ) : null}
              {cloudAdmin && member.status !== 'ended' ? (
                <Button color="error" disabled={busy} onClick={() => run(() => endOrganizationMember(orgId, member.tenantId))} data-testid={`org-end-${member.tenantId}`} sx={BUTTON}>
                  End link
                </Button>
              ) : null}
            </Stack>
          </Stack>
          {openMember === member.tenantId ? <Box sx={{ mt: 1 }}><MemberCohorts org={{ orgId }} member={member} /></Box> : null}
          {billingMember === member.tenantId ? <Box sx={{ mt: 1 }}><MemberBilling orgId={orgId} member={member} /></Box> : null}
        </Box>
      ))}

      {cloudAdmin ? (
        <>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField size="small" label="Customer account id" value={tenantId} onChange={(event) => setTenantId(event.target.value)} inputProps={{ 'data-testid': 'org-propose-tenant' }} />
            <Button
              variant="outlined" disabled={busy || !tenantId.trim()} sx={BUTTON} data-testid="org-propose"
              onClick={() => run(() => proposeOrganizationMember(orgId, tenantId.trim()), () => setTenantId(''))}
            >
              Propose member
            </Button>
          </Stack>
          <Typography variant="h6">Organization Admins</Typography>
          {(detail?.admins || []).map((admin) => (
            <Stack key={admin.principal} direction="row" spacing={1} alignItems="center" justifyContent="space-between">
              <Typography sx={{ overflowWrap: 'anywhere' }}>{admin.principal}</Typography>
              <Button color="error" disabled={busy} onClick={() => run(() => revokeOrganizationAdmin(orgId, admin.principal))} sx={BUTTON}>Remove</Button>
            </Stack>
          ))}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField size="small" label="Email or user id" value={principal} onChange={(event) => setPrincipal(event.target.value)} inputProps={{ 'data-testid': 'org-admin-principal' }} />
            <Button
              variant="outlined" disabled={busy || !principal.trim()} sx={BUTTON} data-testid="org-admin-grant"
              onClick={() => run(() => grantOrganizationAdmin(orgId, { principal: principal.trim() }), () => setPrincipal(''))}
            >
              Add Organization Admin
            </Button>
          </Stack>
        </>
      ) : null}
    </Stack>
  )
}

/** G-94 / FR-SW-SVC-027 / FR-SW-UI-022: organizations above customers. */
export default function OrganizationsPage() {
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  const groups = extractGroupsFromUser(user)
  const orgAdmin = groups.includes('bandit-org-admin')
  const seesOrganizations = caps.cloudAdmin || orgAdmin
  const ownsCustomer = caps.accountOwner && !orgAdmin
  const [orgs, setOrgs] = useState(null)
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!seesOrganizations) return
    const res = await listOrganizations()
    setError(res.error || '')
    const list = res.data?.organizations || []
    setOrgs(list)
    setSelected((current) => current || list[0]?.orgId || '')
  }, [seesOrganizations])
  useEffect(() => { load() }, [load])

  const create = async () => {
    setBusy(true)
    const res = await createOrganization({ name: name.trim() })
    setBusy(false)
    if (res.error) {
      setError(res.error)
      return
    }
    setName('')
    setSelected(res.data?.organization?.orgId || '')
    await load()
  }

  return (
    <PageScaffold
      title="Organizations"
      description="A franchise or management group above several customers. Its Organization Admins see the members' figures together."
    >
      <Stack spacing={3} data-testid="organizations-page">
        {ownsCustomer ? <MembershipPanel /> : null}
        {seesOrganizations ? (
          <Stack spacing={2}>
            {error ? <Alert severity="error">{error}</Alert> : null}
            {orgs === null ? <CircularProgress size={24} aria-label="Loading organizations" /> : null}
            {orgs?.length === 0 ? <Typography color="text.secondary">No organizations yet.</Typography> : null}
            {orgs?.length ? (
              <TextField
                select label="Organization" value={selected} onChange={(event) => setSelected(event.target.value)}
                sx={{ maxWidth: 420 }} data-testid="org-select"
              >
                {orgs.map((org) => <MenuItem key={org.orgId} value={org.orgId}>{org.name}</MenuItem>)}
              </TextField>
            ) : null}
            {caps.cloudAdmin ? (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField size="small" label="New organization name" value={name} onChange={(event) => setName(event.target.value)} inputProps={{ 'data-testid': 'org-new-name' }} />
                <Button variant="contained" disabled={busy || !name.trim()} onClick={create} data-testid="org-create" sx={BUTTON}>Create organization</Button>
              </Stack>
            ) : null}
            {selected ? <OrganizationDetail key={selected} orgId={selected} cloudAdmin={caps.cloudAdmin} /> : null}
          </Stack>
        ) : null}
      </Stack>
    </PageScaffold>
  )
}
