import React, { useEffect, useState } from 'react'
import {
  Box,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import StarRateIcon from '@mui/icons-material/StarRate'
import { listMediaReviews } from '../../api/cloud'

function formatRatedAt(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/**
 * Read-only reviews for a title (GET /booking/experiences/{mediaId}/reviews).
 */
export default function MediaReviewsDialog({
  open,
  onClose,
  mediaId,
  mediaName = '',
  testIdPrefix = 'media-reviews',
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [reviews, setReviews] = useState([])

  useEffect(() => {
    if (!open || !mediaId) return undefined
    let cancelled = false
    setLoading(true)
    setError('')
    setReviews([])
    ;(async () => {
      const { data, error: apiError } = await listMediaReviews(mediaId)
      if (cancelled) return
      setLoading(false)
      if (apiError) {
        setError(apiError)
        return
      }
      setReviews(Array.isArray(data?.reviews) ? data.reviews : [])
    })()
    return () => {
      cancelled = true
    }
  }, [open, mediaId])

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      data-testid={`${testIdPrefix}-dialog`}
    >
      <DialogTitle sx={{ pr: 6 }}>
        Reviews{mediaName ? ` · ${mediaName}` : ''}
        <IconButton
          aria-label="Close reviews"
          onClick={onClose}
          sx={{ position: 'absolute', right: 8, top: 8 }}
          data-testid={`${testIdPrefix}-close`}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={28} />
          </Box>
        ) : null}
        {!loading && error ? (
          <Typography color="error" variant="body2">{error}</Typography>
        ) : null}
        {!loading && !error && reviews.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No verified session reviews yet.
          </Typography>
        ) : null}
        {!loading && !error && reviews.length > 0 ? (
          <Stack spacing={2}>
            {reviews.map((review, index) => (
              <Box
                key={`${review.ratedAt || 'r'}-${index}`}
                data-testid={`${testIdPrefix}-row-${index}`}
                sx={{
                  borderBottom: index < reviews.length - 1 ? 1 : 0,
                  borderColor: 'divider',
                  pb: index < reviews.length - 1 ? 2 : 0,
                }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.5 }}>
                  <StarRateIcon sx={{ fontSize: 18, color: '#f5c518' }} />
                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#f5c518' }}>
                    {review.rating}
                  </Typography>
                  {review.ratedAt ? (
                    <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
                      {formatRatedAt(review.ratedAt)}
                    </Typography>
                  ) : null}
                </Stack>
                <Typography variant="body2" color={review.comment ? 'text.primary' : 'text.secondary'}>
                  {review.comment || 'No written comment.'}
                </Typography>
              </Box>
            ))}
          </Stack>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
