/** G-94 / FR-SW-SVC-027: what the Organizations screen shows, kept apart from the screen to test it. */

const STATUS = {
  pending: 'Waiting for the customer to accept',
  active: 'Member',
  ended: 'Left',
}

export function memberStatusLabel(status) {
  return STATUS[status] || status || 'Unknown'
}

/** A member whose cohorts the Organization Admin may open: active, and sharing Player data. */
export function canManageRosters(member) {
  return member?.status === 'active' && member?.playerDataGranted === true
}

/** The member's Players enrolled at one venue, as the roster editor lists them. */
export function rosterPlayers(players, venueId) {
  return (players || [])
    .filter((player) => player?.userId && (!venueId || player.venueId === venueId))
    .map((player) => ({ userId: player.userId, name: player.name || player.userId, active: player.enrollmentState === 'active' }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

const money = (value) => `$${(Number(value) || 0).toFixed(2)}`

/** Roll-up rows for the table, with the total last. */
export function rollupRows(rollup) {
  if (!rollup) return []
  const row = (name, r) => ({
    name,
    sessions: Number(r?.sessions) || 0,
    reservations: Number(r?.reservations) || 0,
    grossRevenue: money(r?.grossRevenue),
    activeAgreements: Number(r?.activeAgreements) || 0,
    invoicedAmount: money(r?.invoicedAmount),
  })
  const rows = (rollup.tenants || []).map((tenant) => ({ key: tenant.tenantId, ...row(tenant.name || tenant.tenantId, tenant) }))
  if (rows.length) rows.push({ key: 'total', total: true, ...row('All members', rollup.total) })
  return rows
}

const amount = (value) => (value == null || !Number.isFinite(Number(value)) ? '—' : money(value))
const day = (value) => (value ? String(value).slice(0, 10) : '—')
const newestFirst = (key) => (a, b) => String(b?.[key] || '').localeCompare(String(a?.[key] || ''))

/** A member's agreements, invoices and placement statements as table rows, newest first. */
export function memberBillingRows({ agreements = [], invoices = [], statements = [] } = {}) {
  return {
    agreements: [...agreements].sort(newestFirst('termStart')).map((a) => ({
      key: a.agreementId,
      type: a.agreementType || '—',
      status: a.status || '—',
      term: `${day(a.termStart)} to ${a.termEnd ? day(a.termEnd) : 'open'}`,
      machines: (a.deviceIds || []).length,
    })),
    invoices: [...invoices].sort(newestFirst('createdAt')).map((i) => ({
      key: i.invoiceId,
      id: i.invoiceId,
      total: amount(i.totalUsd ?? i.amountDueUsd),
      status: i.status || '—',
      date: day(i.createdAt),
    })),
    statements: [...statements].sort(newestFirst('period')).map((s) => ({
      key: s.statementId,
      period: s.period || '—',
      gross: amount(s.grossSum),
      royalty: s.royalty == null ? '—' : `${amount(s.royalty)}${s.minimumApplied ? ' (minimum)' : ''}`,
      status: s.status || '—',
    })),
  }
}
