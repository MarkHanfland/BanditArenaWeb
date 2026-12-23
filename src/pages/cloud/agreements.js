/**
 * G-233 / FR-SW-SVC-021, SVC-023, SVC-024: what the Agreements tab shows and offers. The cloud
 * decides every change; these only choose which actions to offer and how to label them.
 */

export const AGREEMENT_TYPES = [
  { value: 'purchase', label: 'Purchase' },
  { value: 'lease', label: 'Lease' },
  { value: 'placement', label: 'Placement' },
  { value: 'residential_purchase', label: 'Residential purchase' },
  { value: 'pilot_loan', label: 'Pilot loan' },
  { value: 'short_term_rental', label: 'Short-term rental' },
]

/** Types with no end date: a purchase runs until it is ended. */
export const OPEN_ENDED_TYPES = new Set(['purchase', 'residential_purchase'])

const STATUS = {
  draft: { label: 'Draft', color: 'default' },
  active: { label: 'Active', color: 'success' },
  past_due: { label: 'Past due', color: 'warning' },
  suspended: { label: 'Suspended', color: 'error' },
  ended: { label: 'Ended', color: 'default' },
  bought_out: { label: 'Bought out', color: 'info' },
  returned: { label: 'Returned', color: 'default' },
}

export function agreementStatus(status) {
  return STATUS[status] || { label: status || 'Unknown', color: 'default' }
}

export function agreementTypeLabel(type) {
  return AGREEMENT_TYPES.find((entry) => entry.value === type)?.label || type || '—'
}

const ACTIONS = [
  { action: 'mark_past_due', label: 'Mark past due', from: ['active'] },
  { action: 'issue_dunning_notice', label: 'Send payment reminder', from: ['past_due'] },
  { action: 'extend_grace', label: 'Extend grace', from: ['past_due'], needsUntil: true },
  { action: 'apply_grace', label: 'Suspend (grace over)', from: ['past_due'] },
  { action: 'record_payment', label: 'Record payment', from: ['past_due', 'suspended'] },
  { action: 'buy_out', label: 'Buy out', from: ['active', 'past_due', 'suspended'], types: ['lease'], needsReason: true },
  { action: 'return', label: 'Return', from: ['active', 'past_due', 'suspended'], types: ['lease'], needsReason: true },
  { action: 'close_term', label: 'Close at term', from: ['active', 'past_due'], types: ['pilot_loan', 'short_term_rental'] },
  { action: 'end', label: 'End agreement', from: ['draft', 'active', 'past_due', 'suspended'], needsReason: true },
]

/** The status changes a Cloud Administrator can ask for on this agreement. */
export function agreementActions(agreement) {
  if (!agreement) return []
  return ACTIONS.filter((entry) => entry.from.includes(agreement.status)
    && (!entry.types || entry.types.includes(agreement.agreementType)))
}

/** The request body for a new draft, or the first problem with the form. */
export function draftAgreementBody(form) {
  const type = form.agreementType
  if (!AGREEMENT_TYPES.some((entry) => entry.value === type)) return { error: 'Choose an agreement type' }
  const planId = String(form.planId || '').trim()
  if (!planId) return { error: 'Enter the plan' }
  if (!form.termStart) return { error: 'Enter the start date' }
  if (!OPEN_ENDED_TYPES.has(type) && !form.termEnd) return { error: 'This agreement type needs an end date' }
  if (form.termEnd && form.termEnd < form.termStart) return { error: 'The end date is before the start date' }
  const deviceIds = String(form.deviceIds || '')
    .split(/[\s,]+/)
    .map((id) => id.trim())
    .filter(Boolean)
  return {
    body: {
      agreementType: type,
      planId,
      termStart: form.termStart,
      ...(form.termEnd ? { termEnd: form.termEnd } : {}),
      ...(deviceIds.length ? { deviceIds: [...new Set(deviceIds)] } : {}),
      ...(String(form.maintenancePlanId || '').trim() ? { maintenancePlanId: form.maintenancePlanId.trim() } : {}),
      ...(form.paidInFull ? { paidInFull: true } : {}),
    },
  }
}

/** The month before `now`, as YYYY-MM: the statement an Account Owner usually checks. */
export function previousPeriod(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** The exceptions an Account Owner has still to resolve before the statement can close. */
export function openExceptions(statement) {
  const accepted = new Set(statement?.acceptedExceptionIds || [])
  return (statement?.exceptions || []).filter((exception) => !accepted.has(exception.exceptionId))
}

export function exceptionLabel(exception) {
  if (exception?.kind === 'unpriced') return 'Delivered session without a price'
  if (exception?.kind === 'comp_allowance') return 'Free session beyond the comp allowance'
  return exception?.kind || 'Exception'
}

const INVOICE_STATUS = {
  issued: { label: 'Issued', color: 'info' },
  partially_paid: { label: 'Partly paid', color: 'warning' },
  paid: { label: 'Paid', color: 'success' },
  overdue: { label: 'Overdue', color: 'error' },
  void: { label: 'Void', color: 'default' },
}

/** G-230: how an invoice's status reads; an unpaid invoice past its due date reads overdue. */
export function invoiceStatus(invoice, now = new Date()) {
  const status = invoice?.status
  if ((status === 'issued' || status === 'partially_paid') && invoice.dueAt && Date.parse(invoice.dueAt) < now.getTime()) {
    return INVOICE_STATUS.overdue
  }
  return INVOICE_STATUS[status] || { label: status || 'Unknown', color: 'default' }
}

/** G-230: the body to record a payment or issue a credit note, or the first problem with the form. */
export function invoiceMoneyBody(kind, form) {
  const amountUsd = Math.round(Number(form.amountUsd) * 100) / 100
  if (!(amountUsd > 0)) return { error: 'Enter an amount more than 0' }
  if (kind === 'payment') {
    const transactionId = String(form.transactionId || '').trim()
    if (!transactionId) return { error: 'Enter the payment reference' }
    return { body: { amountUsd, transactionId, ...(form.paidAt ? { paidAt: new Date(`${form.paidAt}T12:00:00Z`).toISOString() } : {}) } }
  }
  const reason = String(form.reason || '').trim()
  if (!reason) return { error: 'A credit note needs a reason' }
  return { body: { amountUsd, reason } }
}
