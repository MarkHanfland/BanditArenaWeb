import test from 'node:test'
import assert from 'node:assert/strict'
import { completionLabel, needsDecision, reviewSummary, reviewToShow } from './accessReview.js'

test('AUTH-016: undecided, suspended, and kept roles still need a decision', () => {
  assert.deepEqual([null, 'suspended', 'kept', 'confirmed', 'removed', 'exempt'].map((decision) => needsDecision({ decision })),
    [true, true, true, false, false, false])
})

test('AUTH-016: the open review shows first, then a lapsed one with roles waiting', () => {
  const lapsed = { reviewId: 'r1', status: 'closed_with_suspensions', suspended: 1, kept: 0 }
  assert.equal(reviewToShow([lapsed, { reviewId: 'r2', status: 'open' }]).reviewId, 'r2')
  assert.equal(reviewToShow([lapsed]).reviewId, 'r1')
  assert.equal(reviewToShow([{ status: 'completed' }, lapsed]), null)
  assert.equal(reviewToShow([]), null)
})

test('AUTH-016: the summary says how many roles wait and what happens', () => {
  assert.match(reviewSummary({ status: 'open', dueAt: '2026-12-30T12:00:00Z' }, null, 1), /^1 role to confirm by .* last active Account Owner/)
  assert.match(reviewSummary(null, null, 0), /No review has been run yet/)
})

test('AUTH-016: review completion reads in plain words for every state', () => {
  const review = { total: 5, confirmed: 2, removed: 1, dueAt: '2026-12-15T12:00:00Z' }
  assert.equal(completionLabel(undefined), 'Not reviewed yet')
  assert.equal(completionLabel({ state: 'never_reviewed', exempt: true, review: null }), 'Not reviewed yet · Exempt from suspension')
  assert.match(completionLabel({ state: 'open', review }), /^2 left, due /)
  assert.match(completionLabel({ state: 'overdue', review }), /^Overdue since .* · 2 left$/)
  assert.match(completionLabel({ state: 'completed', review }), /^Complete /)
  assert.match(completionLabel({ state: 'closed_with_suspensions', review }), /2 not confirmed$/)
})
