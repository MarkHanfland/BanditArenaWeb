/** FR-SW-AUTH-016 access review rules for the Staff & roles page. */

/** Undecided, suspended, and kept-owner roles still need the Account Owner. */
export function needsDecision(item) {
  return !item.decision || item.decision === 'suspended' || item.decision === 'kept'
}

/** The open review, else the newest one when it closed with roles still waiting for a decision. */
export function reviewToShow(reviews = []) {
  const open = reviews.find((review) => review.status === 'open')
  if (open) return open
  const newest = reviews[0]
  return newest?.status === 'closed_with_suspensions' && (newest.suspended || 0) + (newest.kept || 0) > 0 ? newest : null
}

/** Where one customer's access review stands, for the Cloud Administrator's customer list. */
export function completionLabel(row) {
  const day = (iso) => new Date(iso).toLocaleDateString()
  const review = row?.review
  const suffix = row?.exempt ? ' · Exempt from suspension' : ''
  const left = review ? Math.max(0, (review.total || 0) - (review.confirmed || 0) - (review.removed || 0) - (review.exempt || 0)) : 0
  if (!row || row.state === 'never_reviewed') return `Not reviewed yet${suffix}`
  if (row.state === 'overdue') return `Overdue since ${day(review.dueAt)} · ${left} left${suffix}`
  if (row.state === 'open') return `${left} left, due ${day(review.dueAt)}${suffix}`
  if (row.state === 'completed') return `Complete ${day(review.completedAt || review.dueAt)}${suffix}`
  if (row.state === 'closed_with_suspensions') return `Ended ${day(review.dueAt)} · ${left} not confirmed${suffix}`
  return `Ended ${day(review.dueAt)}${suffix}`
}

export function reviewSummary(review, last, waiting) {
  const day = (iso) => new Date(iso).toLocaleDateString()
  if (!review) {
    return last
      ? `No review is open. The last one started ${day(last.openedAt)}. A new one opens every 90 days.`
      : 'No review has been run yet. One opens every 90 days.'
  }
  const roles = waiting === 1 ? '1 role' : `${waiting} roles`
  if (review.status === 'open') {
    return `${roles} to confirm by ${day(review.dueAt)}. Roles not confirmed by then are suspended, except the last active Account Owner.`
  }
  return `The review ended ${day(review.dueAt)} with ${roles} not confirmed. Suspended roles give no access until you confirm them.`
}
