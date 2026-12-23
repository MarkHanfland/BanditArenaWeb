import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Stack,
  Typography,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import StarRateIcon from '@mui/icons-material/StarRate'
import MediaReviewsDialog from '../../components/shared/MediaReviewsDialog'
import {
  MEDIA_BANNER_FRAME_SX,
  MEDIA_BANNER_MEDIA_SX,
} from '../../components/shared/mediaBannerSx'
import {
  catalogLabel,
  durationLongLabel,
  intensityLabel,
  isPlayableDemo,
  isProprietary,
  modesLabel,
  packageSizeLabel,
  playerModeLabel,
  priceParts,
  publicRating,
  sessionLengthsLabel,
  versionLabel,
} from '../../components/shared/mediaPresentation'
import { isMultiplayer, multiplayerProfileRows } from './multiplayerProfileView'

const TEAL = '#00d4aa'
const MUTED = '#9aa0a6'
const SURFACE = '#181c20'
const PANEL = '#1e2329'

function SpecRow({ label, value }) {
  if (value == null || value === '') return null
  return (
    <Stack
      direction="row"
      justifyContent="space-between"
      alignItems="baseline"
      spacing={2}
      sx={{
        py: 1,
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        gap: 2,
      }}
    >
      <Typography variant="body2" sx={{ color: MUTED, fontWeight: 600, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{ color: '#fff', textAlign: 'right', overflowWrap: 'anywhere' }}
      >
        {value}
      </Typography>
    </Stack>
  )
}

function RatingControl({ media, onOpen, testIdPrefix }) {
  const rating = publicRating(media || {})
  return (
    <Stack spacing={0.25} alignItems="flex-end" sx={{ flexShrink: 0 }}>
      <Typography variant="caption" sx={{ color: MUTED, fontWeight: 600, letterSpacing: 0.4 }}>
        Rating
      </Typography>
      {!rating.showStars ? (
        <Chip
          size="small"
          label="New"
          sx={{ bgcolor: 'rgba(0,212,170,0.12)', color: TEAL, border: `1px solid ${TEAL}`, fontWeight: 700 }}
        />
      ) : (
        <Stack
          direction="row"
          spacing={0.5}
          alignItems="center"
          onClick={onOpen}
          sx={{ color: '#f5c518', cursor: 'pointer', minHeight: 36 }}
          role="button"
          tabIndex={0}
          aria-label="Read reviews"
          data-testid={`${testIdPrefix}-reviews`}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onOpen()
            }
          }}
        >
          <StarRateIcon sx={{ fontSize: 22 }} />
          <Typography variant="h6" sx={{ fontWeight: 700, color: '#f5c518' }}>
            {rating.average.toFixed(1)}
          </Typography>
          <Typography variant="body2" sx={{ color: MUTED }}>
            ({rating.count})
          </Typography>
        </Stack>
      )}
    </Stack>
  )
}

/**
 * Experience Detail screen — full fields, responsive split layout, sticky select CTA.
 */
export default function MediaDetailScreen({
  media,
  onBack,
  onSelect,
  testIdPrefix = 'media-detail',
  hidden = false,
}) {
  const headingRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [reviewsOpen, setReviewsOpen] = useState(false)
  const image = media?.image || media?.cover
  const playable = isPlayableDemo(media?.demoVideo)
  const tags = Array.isArray(media?.tags) ? media.tags : []
  const price = priceParts(media || {})

  useEffect(() => {
    setPlaying(false)
    if (!hidden) headingRef.current?.focus?.()
  }, [media?.mediaId, hidden])

  const specs = useMemo(() => {
    if (!media) return []
    const rating = publicRating(media)
    return [
      { label: 'Catalog', value: catalogLabel(media) },
      {
        label: 'Rating',
        value: rating.showStars
          ? `${rating.average.toFixed(1)} (${rating.count} reviews)`
          : 'New',
      },
      { label: 'Media price', value: priceParts(media).display },
      { label: 'Age rating', value: media.ageRating || null },
      { label: 'Activity', value: intensityLabel(media.intensityLevel, { activity: true }) },
      { label: 'Players', value: playerModeLabel(media) },
      { label: 'Modes', value: modesLabel(media) },
      { label: 'Recommended length', value: durationLongLabel(media) },
      { label: 'Session lengths', value: sessionLengthsLabel(media) },
      { label: 'Package size', value: packageSizeLabel(media) },
      { label: 'Version', value: versionLabel(media) },
      media.testMedia
        ? { label: 'Test media', value: `Simulator · ${media.simulationMode || 'random'}` }
        : null,
      media.deterministicConfig && media.testMedia
        ? { label: 'Scene', value: media.deterministicConfig }
        : null,
      { label: 'Media ID', value: media.mediaId },
    ].filter((row) => row && row.value)
  }, [media])

  if (!media) {
    return (
      <Box
        sx={{
          display: hidden ? 'none' : 'flex',
          height: '100%',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: 2,
          bgcolor: SURFACE,
        }}
      >
        <Typography color="text.secondary">Select a title</Typography>
        <Button onClick={onBack} startIcon={<ArrowBackIcon />}>Back to search</Button>
      </Box>
    )
  }

  return (
    <>
      <Box
        data-testid={`${testIdPrefix}-screen`}
        aria-hidden={hidden || undefined}
        sx={{
          height: '100%',
          minHeight: 0,
          minWidth: 0,
          width: '100%',
          display: hidden ? 'none' : 'flex',
          flexDirection: 'column',
          bgcolor: SURFACE,
          boxSizing: 'border-box',
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          spacing={1}
          sx={{
            flexShrink: 0,
            px: { xs: 1.5, sm: 2, md: 3, lg: 4 },
            pt: { xs: 1.5, md: 2 },
            pb: 1,
          }}
        >
          <Button
            startIcon={<ArrowBackIcon />}
            onClick={onBack}
            data-testid={`${testIdPrefix}-back`}
            sx={{
              color: MUTED,
              textTransform: 'none',
              fontWeight: 700,
              minWidth: 0,
              px: { xs: 0.75, sm: 1.25 },
              '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,0.06)' },
            }}
          >
            Back to search
          </Button>
          <Typography
            component="h2"
            sx={{
              flex: 1,
              textAlign: 'center',
              fontWeight: 800,
              color: '#fff',
              fontSize: 'clamp(1.15rem, 1rem + 0.7vw, 1.55rem)',
              pr: { xs: 0, sm: 10 },
            }}
          >
            Experience Detail
          </Typography>
        </Stack>

        <Box
          sx={{
            flex: '1 1 auto',
            minHeight: 0,
            overflowY: 'auto',
            px: { xs: 1.5, sm: 2, md: 3, lg: 4 },
            pb: 2,
          }}
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                md: 'minmax(0, 1.15fr) minmax(0, 1fr)',
                lg: 'minmax(0, 1.25fr) minmax(320px, 0.9fr)',
              },
              gap: { xs: 2, md: 3, lg: 4 },
              alignItems: 'start',
              maxWidth: 1400,
              mx: 'auto',
              width: '100%',
            }}
          >
            <Box
              sx={{
                ...MEDIA_BANNER_FRAME_SX,
                borderRadius: 2.5,
                bgcolor: '#0f1114',
                width: '100%',
              }}
              data-testid={`${testIdPrefix}-banner`}
            >
              {playing && playable ? (
                <Box
                  component="video"
                  src={media.demoVideo}
                  controls
                  autoPlay
                  playsInline
                  poster={image || undefined}
                  data-testid={`${testIdPrefix}-video`}
                  sx={{
                    ...MEDIA_BANNER_MEDIA_SX,
                    objectFit: 'contain',
                    bgcolor: '#000',
                  }}
                />
              ) : (
                <>
                  {image ? (
                    <Box
                      component="img"
                      src={image}
                      alt={media.name || 'Experience'}
                      sx={MEDIA_BANNER_MEDIA_SX}
                    />
                  ) : null}
                  {playable ? (
                    <IconButton
                      aria-label="Play trailer"
                      onClick={() => setPlaying(true)}
                      data-testid={`${testIdPrefix}-play`}
                      sx={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        width: { xs: 72, md: 88 },
                        height: { xs: 72, md: 88 },
                        bgcolor: 'rgba(0,0,0,0.45)',
                        color: '#fff',
                        border: '2px solid rgba(255,255,255,0.7)',
                        '&:hover': { bgcolor: 'rgba(0,0,0,0.6)' },
                      }}
                    >
                      <PlayArrowIcon sx={{ fontSize: { xs: 40, md: 48 } }} />
                    </IconButton>
                  ) : null}
                </>
              )}
            </Box>

            <Stack spacing={2} sx={{ minWidth: 0 }}>
              <Stack spacing={1}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="flex-start"
                  spacing={1.5}
                >
                  <Typography
                    ref={headingRef}
                    component="h3"
                    tabIndex={-1}
                    sx={{
                      fontWeight: 800,
                      color: '#fff',
                      fontSize: 'clamp(1.6rem, 1.25rem + 1.4vw, 2.4rem)',
                      lineHeight: 1.15,
                      outline: 'none',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {media.name}
                  </Typography>
                  <RatingControl
                    media={media}
                    onOpen={() => setReviewsOpen(true)}
                    testIdPrefix={testIdPrefix}
                  />
                </Stack>

                <Stack spacing={0.25}>
                  <Typography variant="caption" sx={{ color: MUTED, fontWeight: 600, letterSpacing: 0.4 }}>
                    Media price
                  </Typography>
                  <Typography
                    data-testid={`${testIdPrefix}-price`}
                    sx={{
                      fontWeight: 800,
                      color: price.included ? TEAL : '#fff',
                      fontSize: 'clamp(1.35rem, 1.15rem + 0.9vw, 1.85rem)',
                      lineHeight: 1.2,
                    }}
                  >
                    {price.display}
                  </Typography>
                </Stack>
              </Stack>

              <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
                <Chip
                  size="small"
                  label={catalogLabel(media)}
                  sx={{
                    bgcolor: isProprietary(media) ? 'rgba(0,212,170,0.15)' : 'rgba(255,255,255,0.08)',
                    color: isProprietary(media) ? TEAL : MUTED,
                    fontWeight: 600,
                  }}
                />
                {media.ageRating ? (
                  <Chip size="small" label={media.ageRating} sx={{ bgcolor: 'rgba(255,255,255,0.08)', color: '#fff' }} />
                ) : null}
                {media.intensityLevel ? (
                  <Chip
                    size="small"
                    label={intensityLabel(media.intensityLevel, { activity: true })}
                    sx={{ bgcolor: 'rgba(255,255,255,0.08)', color: '#fff' }}
                  />
                ) : null}
                <Chip size="small" label={playerModeLabel(media)} sx={{ bgcolor: 'rgba(255,255,255,0.08)', color: '#fff' }} />
                {durationLongLabel(media) ? (
                  <Chip size="small" label={durationLongLabel(media)} sx={{ bgcolor: 'rgba(255,255,255,0.08)', color: '#fff' }} />
                ) : null}
              </Stack>

              <Typography
                sx={{
                  color: 'rgba(255,255,255,0.9)',
                  lineHeight: 1.65,
                  fontSize: 'clamp(0.98rem, 0.92rem + 0.3vw, 1.12rem)',
                }}
              >
                {media.description || 'No description yet.'}
              </Typography>

              {tags.length ? (
                <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
                  {tags.map((tag) => (
                    <Chip
                      key={tag}
                      size="small"
                      label={`#${String(tag).replace(/^#/, '')}`}
                      sx={{ bgcolor: 'rgba(255,255,255,0.06)', color: MUTED }}
                    />
                  ))}
                </Stack>
              ) : null}

              <Box
                sx={{
                  mt: 0.5,
                  p: { xs: 1.5, md: 2 },
                  borderRadius: 2,
                  bgcolor: PANEL,
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
                data-testid={`${testIdPrefix}-specs`}
              >
                <Typography
                  variant="overline"
                  sx={{ color: MUTED, letterSpacing: 1.2, fontWeight: 700 }}
                >
                  Experience details
                </Typography>
                <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)', mb: 0.5, mt: 0.75 }} />
                {specs.map((row) => (
                  <SpecRow key={row.label} label={row.label} value={row.value} />
                ))}
              </Box>

              {isMultiplayer(media) && multiplayerProfileRows(media.multiplayerProfile).length ? (
                <Box
                  sx={{
                    p: { xs: 1.5, md: 2 },
                    borderRadius: 2,
                    bgcolor: PANEL,
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                  data-testid={`${testIdPrefix}-group-play`}
                >
                  <Typography variant="overline" sx={{ color: MUTED, letterSpacing: 1.2, fontWeight: 700 }}>
                    Group play
                  </Typography>
                  <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)', mb: 0.5, mt: 0.75 }} />
                  {multiplayerProfileRows(media.multiplayerProfile).map((row) => (
                    <SpecRow key={row.label} label={row.label} value={row.value} />
                  ))}
                  <Typography variant="caption" sx={{ color: MUTED, display: 'block', mt: 1 }}>
                    Set by the title's package; it changes only with a new version.
                  </Typography>
                </Box>
              ) : null}

              <Button
                variant="contained"
                onClick={() => onSelect(media)}
                data-testid={`${testIdPrefix}-select-inline`}
                sx={{
                  display: { xs: 'none', md: 'inline-flex' },
                  alignSelf: 'stretch',
                  bgcolor: TEAL,
                  color: '#041410',
                  fontWeight: 800,
                  px: 3,
                  py: 1.35,
                  minHeight: 52,
                  borderRadius: 999,
                  textTransform: 'none',
                  fontSize: '1.05rem',
                  '&:hover': { bgcolor: '#00e6b8' },
                }}
              >
                Select Experience
              </Button>
            </Stack>
          </Box>
        </Box>

        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={1.5}
          sx={{
            display: { xs: 'flex', md: 'none' },
            flexShrink: 0,
            px: { xs: 1.5, sm: 2 },
            py: 1.5,
            borderTop: '1px solid rgba(255,255,255,0.08)',
            bgcolor: '#15181c',
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: MUTED, display: 'block' }}>
              Media price
            </Typography>
            <Typography
              sx={{
                fontWeight: 800,
                color: price.included ? TEAL : '#fff',
                fontSize: '1.35rem',
                lineHeight: 1.2,
              }}
            >
              {price.display}
            </Typography>
          </Box>
          <Button
            variant="contained"
            onClick={() => onSelect(media)}
            data-testid={`${testIdPrefix}-select`}
            sx={{
              bgcolor: TEAL,
              color: '#041410',
              fontWeight: 800,
              px: 2.5,
              py: 1.25,
              minHeight: 48,
              borderRadius: 999,
              textTransform: 'none',
              flexShrink: 0,
              fontSize: '1rem',
              '&:hover': { bgcolor: '#00e6b8' },
            }}
          >
            Select Experience
          </Button>
        </Stack>
      </Box>

      <MediaReviewsDialog
        open={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
        mediaId={media.mediaId}
        mediaName={media.name}
        testIdPrefix={`${testIdPrefix}-reviews`}
      />
    </>
  )
}
