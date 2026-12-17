import React, { useEffect, useMemo, useState } from 'react'
import { Box } from '@mui/material'
import { useMediaSelection } from '../../session/MediaSelectionContext'
import MediaBrowseScreen from './MediaBrowseScreen'
import MediaDetailScreen from './MediaDetailScreen'
import MediaReviewsDialog from '../../components/shared/MediaReviewsDialog'

/**
 * Main-stage media selection navigation: Browse → Detail → Select / Back.
 * Both screens stay mounted so search/filters survive Back to search.
 * Reviews remain a dialog (from browse rating or detail rating).
 */
export default function MediaSelectionFlow() {
  const {
    active,
    session,
    closeMediaSelection,
    completeMediaSelection,
    showBrowse,
    showDetail,
  } = useMediaSelection()
  const [reviewsTarget, setReviewsTarget] = useState(null)

  useEffect(() => {
    if (!active) {
      setReviewsTarget(null)
      return undefined
    }
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (reviewsTarget) {
        setReviewsTarget(null)
        return
      }
      if (session?.view === 'detail') showBrowse()
      else closeMediaSelection()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, session?.view, showBrowse, closeMediaSelection, reviewsTarget])

  const detailMedia = useMemo(() => {
    if (!session?.detailMediaId) return null
    return (session.media || []).find((item) => item.mediaId === session.detailMediaId) || null
  }, [session])

  if (!active || !session) return null

  const prefix = session.testIdPrefix || 'media-select'
  const onBrowse = session.view !== 'detail'

  return (
    <Box
      role="region"
      aria-label={onBrowse ? 'Browse experiences' : 'Experience detail'}
      data-testid={`${prefix}-flow`}
      sx={{
        height: '100%',
        minHeight: 0,
        minWidth: 0,
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
      }}
    >
      <MediaBrowseScreen
        media={session.media}
        selectedMediaId={session.selectedMediaId}
        venueName={session.venueName}
        policyProfile={session.policyProfile}
        onOpenDetail={(item) => showDetail(item.mediaId)}
        onBack={closeMediaSelection}
        onOpenReviews={(item) => setReviewsTarget(item)}
        testIdPrefix={`${prefix}-browse`}
        hidden={!onBrowse}
      />
      <MediaDetailScreen
        media={detailMedia}
        onBack={showBrowse}
        onSelect={completeMediaSelection}
        testIdPrefix={`${prefix}-detail`}
        hidden={onBrowse}
      />
      <MediaReviewsDialog
        open={Boolean(reviewsTarget)}
        onClose={() => setReviewsTarget(null)}
        mediaId={reviewsTarget?.mediaId}
        mediaName={reviewsTarget?.name}
        testIdPrefix={`${prefix}-browse-reviews`}
      />
    </Box>
  )
}
