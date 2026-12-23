/**
 * G-220 / FR-SW-SVC-012: the next steps the Support page offers a Field Service Technician for a
 * ticket, an RMA, a parts order or a maintenance window. The cloud records whatever status it is
 * sent; these keep the buttons to the forward steps of each record's life.
 */

const LABEL = {
  open: 'Open',
  in_progress: 'In progress',
  waiting: 'Waiting',
  resolved: 'Resolved',
  closed: 'Closed',
  requested: 'Requested',
  approved: 'Approved',
  rejected: 'Rejected',
  shipped: 'Shipped',
  received: 'Received',
  replaced: 'Replaced',
  draft: 'Draft',
  submitted: 'Submitted',
  ordered: 'Ordered',
  fulfilled: 'Fitted',
  cancelled: 'Cancelled',
  scheduled: 'Scheduled',
  completed: 'Completed',
}

export function statusLabel(status) {
  return LABEL[status] || status || '—'
}

const NEXT = {
  ticket: {
    open: ['in_progress', 'waiting', 'resolved'],
    in_progress: ['waiting', 'resolved'],
    waiting: ['in_progress', 'resolved'],
    resolved: ['closed', 'in_progress'],
  },
  rma: {
    requested: ['approved', 'rejected'],
    approved: ['shipped'],
    shipped: ['received'],
    received: ['replaced', 'closed'],
    replaced: ['closed'],
  },
  partsOrder: {
    draft: ['submitted', 'cancelled'],
    submitted: ['approved', 'cancelled'],
    approved: ['ordered', 'cancelled'],
    ordered: ['shipped'],
    shipped: ['received'],
    received: ['fulfilled'],
  },
  window: {
    scheduled: ['in_progress', 'cancelled'],
    in_progress: ['completed'],
  },
}

/** The statuses offered next for a record of this kind ('ticket', 'rma', 'partsOrder', 'window'). */
export function nextStatuses(kind, status) {
  return NEXT[kind]?.[status] || []
}

/** Steps that fit a part on the machine: the console asks for the new serial number first. */
export function fitsPart(kind, status) {
  return (kind === 'rma' && status === 'replaced') || (kind === 'partsOrder' && status === 'fulfilled')
}

export function statusColor(status) {
  if (['open', 'requested', 'submitted', 'scheduled', 'draft'].includes(status)) return 'warning'
  if (['in_progress', 'approved', 'ordered', 'shipped', 'received', 'waiting'].includes(status)) return 'info'
  if (['resolved', 'closed', 'replaced', 'fulfilled', 'completed'].includes(status)) return 'success'
  if (['rejected', 'cancelled'].includes(status)) return 'default'
  return 'default'
}

/** The body for a new maintenance window, or the first problem with the form. */
export function windowBody(form) {
  const instanceId = String(form.instanceId || '').trim()
  if (!instanceId) return { error: 'Enter the treadmill' }
  const starts = Date.parse(form.startsAt || '')
  const ends = Date.parse(form.endsAt || '')
  if (!Number.isFinite(starts) || !Number.isFinite(ends)) return { error: 'Enter the start and end' }
  if (ends <= starts) return { error: 'The window must end after it starts' }
  return {
    body: {
      instanceId,
      startsAt: new Date(starts).toISOString(),
      endsAt: new Date(ends).toISOString(),
      lockOnStart: form.lockOnStart !== false,
      ...(String(form.description || '').trim() ? { description: form.description.trim() } : {}),
      ...(String(form.ticketId || '').trim() ? { ticketId: form.ticketId.trim() } : {}),
    },
  }
}
