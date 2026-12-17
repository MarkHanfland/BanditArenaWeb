import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box,
  Button,
  Chip,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import SearchIcon from '@mui/icons-material/Search'
import StarRateIcon from '@mui/icons-material/StarRate'
import { PROFILE_LABEL } from '../../session/VenueContext'
import {
  MEDIA_BANNER_FRAME_SX,
  MEDIA_BANNER_MEDIA_SX,
} from '../../components/shared/mediaBannerSx'
import {
  catalogLabel,
  durationLabel,
  intensityChipLabel,
  isProprietary,
  matchesMediaSearch,
  playerModeLabel,
  priceParts,
  publicRating,
} from '../../components/shared/mediaPresentation'

const TEAL = '#00d4aa'
const CARD = '#22262b'
const MUTED = '#9aa0a6'
const SURFACE = '#181c20'

const FILTERS = [
  { id: 'price', label: 'Price' },
  { id: 'maturity', label: 'Maturity (8+, 13+, 18+)' },
  { id: 'activity', label: 'Activity Level (Low, Mod...)' },
  { id: 'bestRated', label: 'Best Rated' },
  { id: 'proprietary', label: 'Proprietary / In-House' },
]

function RatingBadge({ item, onOpenReviews }) {
  const rating = publicRating(item)
  if (!rating.showStars) {
    return (
      <Chip
        size="small"
        label="New"
        sx={{
          height: 22,
          bgcolor: 'rgba(0, 212, 170, 0.12)',
          color: TEAL,
          border: `1px solid ${TEAL}`,
          fontWeight: 600,
        }}
      />
    )
  }
  return (
    <Stack
      direction="row"
      spacing={0.5}
      alignItems="center"
      onClick={onOpenReviews ? (e) => { e.stopPropagation(); onOpenReviews(item) } : undefined}
      sx={{
        color: '#f5c518',
        cursor: onOpenReviews ? 'pointer' : 'default',
        flexShrink: 0,
        minHeight: 28,
      }}
      role={onOpenReviews ? 'button' : undefined}
      tabIndex={onOpenReviews ? 0 : undefined}
      aria-label={onOpenReviews ? 'Read reviews' : undefined}
      onKeyDown={onOpenReviews ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          onOpenReviews(item)
        }
      } : undefined}
    >
      <StarRateIcon sx={{ fontSize: 16 }} />
      <Typography variant="body2" sx={{ fontWeight: 700, color: '#f5c518', lineHeight: 1 }}>
        {rating.average.toFixed(1)}
      </Typography>
      <Typography variant="caption" sx={{ color: MUTED }}>
        ({rating.count})
      </Typography>
    </Stack>
  )
}

function MetaBits({ item }) {
  const price = priceParts(item)
  const activity = intensityChipLabel(item.intensityLevel)
  const duration = durationLabel(item)
  const bits = [
    { key: 'price', label: price.display, color: price.included ? TEAL : MUTED, weight: 700 },
    isProprietary(item) ? { key: 'cat', label: 'In-House', color: TEAL, weight: 600 } : null,
    item.ageRating ? { key: 'age', label: item.ageRating, color: MUTED, weight: 500 } : null,
    activity ? { key: 'act', label: activity, color: MUTED, weight: 500 } : null,
    { key: 'players', label: [playerModeLabel(item), duration].filter(Boolean).join(' · '), color: MUTED, weight: 500 },
  ].filter(Boolean)

  return (
    <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 0.75 }}>
      {bits.map((bit, index) => (
        <React.Fragment key={bit.key}>
          {index > 0 ? (
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.25)' }}>·</Typography>
          ) : null}
          <Typography variant="caption" sx={{ color: bit.color, fontWeight: bit.weight }}>
            {bit.label}
          </Typography>
        </React.Fragment>
      ))}
    </Stack>
  )
}

/** Dense horizontal card — used on narrow stages. */
function CompactBrowseCard({ item, selected, onOpen, onOpenReviews, testIdPrefix }) {
  const image = item.image || item.cover
  return (
    <Box
      component="button"
      type="button"
      onClick={() => onOpen(item)}
      data-testid={`${testIdPrefix}-card-${item.mediaId}`}
      sx={{
        display: 'flex',
        gap: 1.5,
        width: '100%',
        textAlign: 'left',
        border: selected ? `2px solid ${TEAL}` : '1px solid rgba(255,255,255,0.08)',
        borderRadius: 2,
        bgcolor: CARD,
        p: 1.25,
        cursor: 'pointer',
        color: 'inherit',
        font: 'inherit',
        minWidth: 0,
        '&:hover': { borderColor: TEAL, bgcolor: '#2a2f36' },
        '&:focus-visible': { outline: `2px solid ${TEAL}`, outlineOffset: 2 },
      }}
    >
      <Box
        sx={{
          ...MEDIA_BANNER_FRAME_SX,
          width: 104,
          flex: '0 0 104px',
          borderRadius: 1.5,
          bgcolor: '#0f1114',
        }}
      >
        {image ? <Box component="img" src={image} alt="" sx={MEDIA_BANNER_MEDIA_SX} /> : null}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
          <Typography
            variant="subtitle1"
            sx={{
              fontWeight: 700,
              color: '#fff',
              lineHeight: 1.25,
              overflowWrap: 'anywhere',
              fontSize: 'clamp(0.95rem, 0.9rem + 0.3vw, 1.1rem)',
            }}
          >
            {item.name || item.mediaId}
          </Typography>
          <RatingBadge item={item} onOpenReviews={onOpenReviews} />
        </Stack>
        {item.description ? (
          <Typography
            variant="body2"
            sx={{
              mt: 0.5,
              color: MUTED,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              lineHeight: 1.4,
            }}
          >
            {item.description}
          </Typography>
        ) : null}
        <MetaBits item={item} />
      </Box>
    </Box>
  )
}

/** Vertical grid card — fills available columns on tablet/desktop. */
function GridBrowseCard({ item, selected, onOpen, onOpenReviews, testIdPrefix }) {
  const image = item.image || item.cover
  const price = priceParts(item)
  const activity = intensityChipLabel(item.intensityLevel)
  const duration = durationLabel(item)
  const tags = Array.isArray(item.tags) ? item.tags.slice(0, 3) : []

  return (
    <Box
      component="button"
      type="button"
      onClick={() => onOpen(item)}
      data-testid={`${testIdPrefix}-card-${item.mediaId}`}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        textAlign: 'left',
        border: selected ? `2px solid ${TEAL}` : '1px solid rgba(255,255,255,0.08)',
        borderRadius: 2.5,
        bgcolor: CARD,
        p: 0,
        overflow: 'hidden',
        cursor: 'pointer',
        color: 'inherit',
        font: 'inherit',
        minWidth: 0,
        transition: 'border-color 120ms ease, transform 120ms ease, box-shadow 120ms ease',
        '&:hover': {
          borderColor: TEAL,
          transform: 'translateY(-2px)',
          boxShadow: '0 10px 24px rgba(0,0,0,0.28)',
        },
        '&:focus-visible': { outline: `2px solid ${TEAL}`, outlineOffset: 2 },
      }}
    >
      <Box sx={{ ...MEDIA_BANNER_FRAME_SX, bgcolor: '#0f1114', borderRadius: 0 }}>
        {image ? <Box component="img" src={image} alt="" sx={MEDIA_BANNER_MEDIA_SX} /> : null}
        <Chip
          size="small"
          label={price.display}
          sx={{
            position: 'absolute',
            top: 10,
            left: 10,
            height: 26,
            fontWeight: 700,
            bgcolor: price.included ? 'rgba(0,212,170,0.92)' : 'rgba(15,17,20,0.82)',
            color: price.included ? '#041410' : '#fff',
          }}
        />
      </Box>

      <Stack spacing={1} sx={{ p: { xs: 1.5, md: 1.75 }, flex: '1 1 auto', minWidth: 0 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
          <Typography
            variant="h6"
            sx={{
              fontWeight: 800,
              color: '#fff',
              lineHeight: 1.2,
              fontSize: 'clamp(1.05rem, 0.95rem + 0.45vw, 1.3rem)',
              overflowWrap: 'anywhere',
            }}
          >
            {item.name || item.mediaId}
          </Typography>
          <RatingBadge item={item} onOpenReviews={onOpenReviews} />
        </Stack>

        {item.description ? (
          <Typography
            variant="body2"
            sx={{
              color: MUTED,
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              lineHeight: 1.45,
              minHeight: '4.35em',
            }}
          >
            {item.description}
          </Typography>
        ) : (
          <Box sx={{ minHeight: '4.35em' }} />
        )}

        <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
          <Chip
            size="small"
            label={catalogLabel(item)}
            sx={{
              height: 24,
              fontWeight: 600,
              bgcolor: isProprietary(item) ? 'rgba(0,212,170,0.12)' : 'rgba(255,255,255,0.06)',
              color: isProprietary(item) ? TEAL : MUTED,
            }}
          />
          {item.ageRating ? (
            <Chip size="small" label={item.ageRating} sx={{ height: 24, bgcolor: 'rgba(255,255,255,0.06)', color: '#fff' }} />
          ) : null}
          {activity ? (
            <Chip size="small" label={activity} sx={{ height: 24, bgcolor: 'rgba(255,255,255,0.06)', color: '#fff' }} />
          ) : null}
          <Chip
            size="small"
            label={[playerModeLabel(item), duration].filter(Boolean).join(' · ')}
            sx={{ height: 24, bgcolor: 'rgba(255,255,255,0.06)', color: '#fff' }}
          />
        </Stack>

        {tags.length ? (
          <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
            {tags.map((tag) => (
              <Typography key={tag} variant="caption" sx={{ color: MUTED }}>
                #{String(tag).replace(/^#/, '')}
              </Typography>
            ))}
          </Stack>
        ) : null}
      </Stack>
    </Box>
  )
}

/**
 * Browse Experiences screen — responsive card grid that fills the main stage.
 * Search/filter state is preserved while detail is open (parent keeps this mounted).
 */
export default function MediaBrowseScreen({
  media = [],
  selectedMediaId = '',
  venueName = '',
  policyProfile = 'booking',
  onOpenDetail,
  onBack,
  onOpenReviews,
  testIdPrefix = 'media-browse',
  hidden = false,
}) {
  const headingRef = useRef(null)
  const [search, setSearch] = useState('')
  const [activeFilters, setActiveFilters] = useState(() => new Set())
  const [maturity, setMaturity] = useState(null)
  const [activity, setActivity] = useState(null)
  const [priceSort, setPriceSort] = useState(false)
  const [compactLayout, setCompactLayout] = useState(false)

  useEffect(() => {
    if (hidden) return undefined
    headingRef.current?.focus?.()
    return undefined
  }, [hidden])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const mq = window.matchMedia('(max-width: 699px)')
    const sync = () => setCompactLayout(Boolean(mq.matches))
    sync()
    mq.addEventListener?.('change', sync)
    return () => mq.removeEventListener?.('change', sync)
  }, [])

  const filtered = useMemo(() => {
    let list = media.filter((item) => matchesMediaSearch(item, search))
    if (activeFilters.has('proprietary')) list = list.filter((item) => isProprietary(item))
    if (maturity) list = list.filter((item) => String(item.ageRating || '') === maturity)
    if (activity) list = list.filter((item) => String(item.intensityLevel || '').toLowerCase() === activity)
    list = list.slice()
    if (activeFilters.has('bestRated')) {
      list.sort((a, b) => {
        const ar = publicRating(a)
        const br = publicRating(b)
        if (ar.showStars !== br.showStars) return ar.showStars ? -1 : 1
        const diff = (br.average || 0) - (ar.average || 0)
        if (diff !== 0) return diff
        return (br.count || 0) - (ar.count || 0)
      })
    } else if (priceSort) {
      list.sort((a, b) => {
        const ap = a.venuePrice ?? a.pricingOverride
        const bp = b.venuePrice ?? b.pricingOverride
        const an = ap == null ? -1 : Number(ap)
        const bn = bp == null ? -1 : Number(bp)
        return an - bn
      })
    } else {
      list.sort((a, b) =>
        String(a.name || a.mediaId).localeCompare(String(b.name || b.mediaId), undefined, { sensitivity: 'base' }),
      )
    }
    return list
  }, [media, search, activeFilters, maturity, activity, priceSort])

  const venueSubtitle = [venueName, PROFILE_LABEL[policyProfile] || PROFILE_LABEL.booking]
    .filter(Boolean)
    .join(' · ')

  const toggleFilter = (id) => {
    if (id === 'price') {
      setPriceSort((v) => !v)
      setActiveFilters((prev) => {
        const next = new Set(prev)
        if (next.has('price')) next.delete('price')
        else next.add('price')
        return next
      })
      return
    }
    if (id === 'maturity') {
      const order = [null, '8+', '13+', '18+']
      const next = order[(order.indexOf(maturity) + 1) % order.length]
      setMaturity(next)
      setActiveFilters((prev) => {
        const copy = new Set(prev)
        if (next) copy.add('maturity')
        else copy.delete('maturity')
        return copy
      })
      return
    }
    if (id === 'activity') {
      const order = [null, 'low', 'moderate', 'high']
      const next = order[(order.indexOf(activity) + 1) % order.length]
      setActivity(next)
      setActiveFilters((prev) => {
        const copy = new Set(prev)
        if (next) copy.add('activity')
        else copy.delete('activity')
        return copy
      })
      return
    }
    setActiveFilters((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const filterLabel = (filter) => {
    if (filter.id === 'maturity' && maturity) return `Maturity ${maturity}`
    if (filter.id === 'activity' && activity) {
      return `Activity ${activity.charAt(0).toUpperCase()}${activity.slice(1)}`
    }
    return filter.label
  }

  return (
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
        px: { xs: 1.5, sm: 2, md: 3, lg: 4 },
        pt: { xs: 1.5, md: 2 },
        pb: { xs: 1.5, md: 2 },
        boxSizing: 'border-box',
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{ flexShrink: 0, mb: { xs: 1.5, md: 2 } }}
      >
        <Button
          startIcon={<CloseIcon />}
          onClick={onBack}
          data-testid={`${testIdPrefix}-back`}
          aria-label="Close browse"
          sx={{
            color: MUTED,
            textTransform: 'none',
            fontWeight: 700,
            minWidth: 0,
            px: { xs: 1, sm: 1.25 },
            '& .MuiButton-startIcon': { mr: { xs: 0, sm: 0.75 } },
            '&:hover': { color: '#fff', bgcolor: 'rgba(255,255,255,0.06)' },
          }}
        >
          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
            Close
          </Box>
        </Button>
        <Box sx={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
          <Typography
            ref={headingRef}
            component="h2"
            tabIndex={-1}
            sx={{
              fontWeight: 800,
              color: '#fff',
              fontSize: 'clamp(1.35rem, 1.1rem + 1vw, 1.9rem)',
              outline: 'none',
            }}
          >
            Browse Experiences
          </Typography>
          {venueSubtitle ? (
            <Typography variant="body2" sx={{ color: MUTED, mt: 0.25 }}>
              {venueSubtitle}
            </Typography>
          ) : null}
        </Box>
        <Box sx={{ width: { xs: 40, sm: 88 }, flexShrink: 0 }} aria-hidden />
      </Stack>

      <TextField
        size="small"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search titles, tags, or description..."
        inputProps={{ 'data-testid': `${testIdPrefix}-search` }}
        fullWidth
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon sx={{ color: MUTED }} />
            </InputAdornment>
          ),
        }}
        sx={{
          flexShrink: 0,
          mb: 1.5,
          maxWidth: { xs: '100%', md: 720 },
          alignSelf: { xs: 'stretch', md: 'center' },
          width: '100%',
          '& .MuiOutlinedInput-root': {
            bgcolor: CARD,
            borderRadius: 999,
            color: '#fff',
            '& fieldset': { borderColor: 'transparent' },
            '&:hover fieldset': { borderColor: 'rgba(255,255,255,0.12)' },
            '&.Mui-focused fieldset': { borderColor: TEAL },
          },
        }}
      />

      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        flexWrap="wrap"
        justifyContent={{ xs: 'flex-start', md: 'center' }}
        sx={{ flexShrink: 0, mb: 2 }}
        data-testid={`${testIdPrefix}-filters`}
      >
        {FILTERS.map((filter) => {
          const active = activeFilters.has(filter.id)
          return (
            <Chip
              key={filter.id}
              label={filterLabel(filter)}
              onClick={() => toggleFilter(filter.id)}
              data-testid={`${testIdPrefix}-filter-${filter.id}`}
              sx={{
                fontWeight: 600,
                minHeight: 36,
                bgcolor: active ? TEAL : 'transparent',
                color: active ? '#041410' : MUTED,
                border: active ? `1px solid ${TEAL}` : '1px solid rgba(255,255,255,0.2)',
                '&:hover': { bgcolor: active ? TEAL : 'rgba(255,255,255,0.06)' },
              }}
            />
          )
        })}
      </Stack>

      <Typography variant="caption" sx={{ color: MUTED, mb: 1, flexShrink: 0 }}>
        {filtered.length} title{filtered.length === 1 ? '' : 's'}
        {search.trim() || activeFilters.size ? ' match' : ' available'}
      </Typography>

      <Box
        sx={{
          flex: '1 1 auto',
          minHeight: 0,
          overflowY: 'auto',
          width: '100%',
        }}
      >
        {filtered.length === 0 ? (
          <Typography variant="body1" sx={{ color: MUTED, py: 6, textAlign: 'center' }}>
            {media.length === 0
              ? 'No titles are posted for this venue.'
              : 'No titles match that search or filter.'}
          </Typography>
        ) : compactLayout ? (
          <Stack spacing={1.25} data-testid={`${testIdPrefix}-list`}>
            {filtered.map((item) => (
              <CompactBrowseCard
                key={item.mediaId}
                item={item}
                selected={item.mediaId === selectedMediaId}
                onOpen={onOpenDetail}
                onOpenReviews={onOpenReviews}
                testIdPrefix={testIdPrefix}
              />
            ))}
          </Stack>
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                sm: 'repeat(auto-fill, minmax(240px, 1fr))',
                md: 'repeat(auto-fill, minmax(280px, 1fr))',
                lg: 'repeat(auto-fill, minmax(300px, 1fr))',
                xl: 'repeat(auto-fill, minmax(320px, 1fr))',
              },
              gap: { sm: 1.75, md: 2.25, lg: 2.5 },
              alignContent: 'start',
              pb: 1,
            }}
            data-testid={`${testIdPrefix}-grid`}
          >
            {filtered.map((item) => (
              <GridBrowseCard
                key={item.mediaId}
                item={item}
                selected={item.mediaId === selectedMediaId}
                onOpen={onOpenDetail}
                onOpenReviews={onOpenReviews}
                testIdPrefix={testIdPrefix}
              />
            ))}
          </Box>
        )}
      </Box>
    </Box>
  )
}
