import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Typography,
} from '@mui/material'
import { decideAccessReviewItem, getAccessReview, listAccessReviews, openAccessReview } from '../../api/cloud'
import { needsDecision, reviewToShow, reviewSummary } from './accessReview'

const day = (iso) => (iso ? new Date(iso).toLocaleDateString() : '')

/**
 * FR-SW-AUTH-016: the Account Owner confirms or removes each role in the periodic access review. A
 * role suspended by a review that ran out can be confirmed here to bring it back.
 */
export default function AccessReviewPanel({ roleLabel, placeLabel, onChanged }) {
  const [review, setReview] = useState(null)
  const [last, setLast] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(null)

  const load = useCallback(async () => {
    const listed = await listAccessReviews()
    if (listed.error) {
      setError(listed.error)
      setLoaded(true)
      return
    }
    const reviews = listed.data?.reviews || []
    setLast(reviews[0] || null)
    const current = reviewToShow(reviews)
    if (!current) {
      setReview(null)
    } else {
      const detail = await getAccessReview(current.reviewId)
      if (detail.error) setError(detail.error)
      else setReview(detail.data?.review || null)
    }
    setLoaded(true)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function start() {
    setBusy(true)
    setError('')
    const result = await openAccessReview()
    setBusy(false)
    if (result.error) setError(result.error)
    await load()
  }

  async function decide(item, decision) {
    setBusy(true)
    setError('')
    const result = await decideAccessReviewItem(review.reviewId, item.bindingId, decision)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    const next = result.data?.review
    if (next) {
      setReview(next.status === 'completed' ? null : next)
      setLast(next)
    }
    onChanged?.()
  }

  if (!loaded) return null
  const waiting = (review?.items || []).filter(needsDecision)

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 3 }} data-testid="access-review">
      <Stack spacing={1.5}>
        <Stack direction="row" spacing={2} justifyContent="space-between" alignItems="center" useFlexGap flexWrap="wrap">
          <Typography variant="subtitle1">Access review</Typography>
          {!review && (
            <Button size="small" variant="outlined" disabled={busy} onClick={start} data-testid="access-review-start">
              Start a review
            </Button>
          )}
        </Stack>
        {error && <Alert severity="error">{error}</Alert>}
        <Typography variant="body2" color="text.secondary" data-testid="access-review-summary">
          {reviewSummary(review, last, waiting.length)}
        </Typography>
        {waiting.map((item) => (
          <Stack
            key={item.bindingId}
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            justifyContent="space-between"
            alignItems={{ sm: 'center' }}
            sx={{ borderTop: 1, borderColor: 'divider', pt: 1.5 }}
            data-testid={`access-review-item-${item.bindingId}`}
          >
            <Stack spacing={0.25} sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
                <Typography sx={{ overflowWrap: 'anywhere' }}>{item.principal}</Typography>
                {item.decision === 'suspended' && <Chip size="small" color="warning" label="Suspended" />}
                {item.flagged && <Chip size="small" variant="outlined" label="Not signed in for 90 days" />}
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {roleLabel(item.role)} · {placeLabel(item)} · {item.lastSignIn ? `Last signed in ${day(item.lastSignIn)}` : 'No sign-in recorded'}
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
              <Button size="small" variant="contained" disabled={busy} onClick={() => decide(item, 'confirm')}>
                {item.decision === 'suspended' ? 'Confirm and restore' : 'Confirm'}
              </Button>
              <Button size="small" color="error" disabled={busy} onClick={() => setRemoving(item)}>Remove</Button>
            </Stack>
          </Stack>
        ))}
      </Stack>
      <Dialog open={Boolean(removing)} onClose={() => setRemoving(null)}>
        <DialogTitle>Remove this role?</DialogTitle>
        <DialogContent>
          <Typography>
            {removing ? `${removing.principal} loses this role: ${roleLabel(removing.role)} · ${placeLabel(removing)}.` : ''}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoving(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              const item = removing
              setRemoving(null)
              decide(item, 'remove')
            }}
          >
            Remove role
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  )
}
