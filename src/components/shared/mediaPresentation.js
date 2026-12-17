/** Shared labels and formatting for media browse / detail / library cards. */

export function usd(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(n) || 0)
}

export function playerModeLabel(item) {
  const min = Number(item?.minPlayers) > 0 ? Number(item.minPlayers) : 1
  const max = Number(item?.maxPlayers) > 0 ? Number(item.maxPlayers) : min
  const modes = Array.isArray(item?.modes) ? item.modes : []
  const group = max > 1 || modes.some((m) => m && m !== 'solo')
  if (group) return `Solo/Group ${min}-${max}`
  return 'Solo'
}

export function intensityLabel(level, { activity = false } = {}) {
  if (!level) return null
  const word = String(level).charAt(0).toUpperCase() + String(level).slice(1).toLowerCase()
  if (activity) {
    if (word === 'High') return 'High Activity'
    if (word === 'Moderate') return 'Moderate Activity'
    if (word === 'Low') return 'Low Activity'
  }
  return activity ? `${word} Intensity` : word
}

export function intensityChipLabel(level) {
  if (!level) return null
  const word = String(level).charAt(0).toUpperCase() + String(level).slice(1).toLowerCase()
  if (word === 'High') return 'High Intensity'
  if (word === 'Moderate') return 'Moderate Intensity'
  if (word === 'Low') return 'Low Intensity'
  return word
}

export function isProprietary(item) {
  return Boolean(
    item?.proprietary
    || item?.locallyRegistered
    || item?.ownerOrgId
    || item?.visibility === 'private'
    || item?.source === 'local',
  )
}

/** F8 / SVC-038: public stars stay hidden until this many verified ratings. */
export const MIN_PUBLIC_RATING_COUNT = 5

/**
 * Player-facing media price with unit (FR-SW-UI-011 cost + cost unit).
 * - Included / Free have no unit
 * - venuePrice / pricingOverride → / session
 * - catalog pricePerMinute → / min
 */
export function priceParts(item) {
  const venue = item?.venuePrice ?? item?.pricingOverride
  if (venue != null && venue !== '') {
    const amount = Number(venue)
    if (!Number.isFinite(amount) || amount <= 0) {
      return { amountLabel: 'Free', unit: null, display: 'Free', included: true }
    }
    const amountLabel = usd(amount)
    return { amountLabel, unit: 'session', display: `${amountLabel} / session`, included: false }
  }
  if (item?.included === true) {
    return { amountLabel: 'Included', unit: null, display: 'Included', included: true }
  }
  const perMinute = item?.pricePerMinute
  if (perMinute == null || Number(perMinute) === 0) {
    return { amountLabel: 'Included', unit: null, display: 'Included', included: true }
  }
  const amountLabel = usd(Number(perMinute))
  return { amountLabel, unit: 'min', display: `${amountLabel} / min`, included: false }
}

export function priceLabel(item) {
  return priceParts(item).display
}

export function durationLabel(item) {
  const minutes = Number(item?.recommendedDurationMin)
  if (!Number.isFinite(minutes) || minutes <= 0) return null
  return `${minutes}m`
}

export function durationLongLabel(item) {
  const minutes = Number(item?.recommendedDurationMin)
  if (!Number.isFinite(minutes) || minutes <= 0) return null
  return `${minutes} min`
}

export function packageSizeLabel(item) {
  const mb = Number(item?.packageSizeMb)
  if (!Number.isFinite(mb) || mb <= 0) return null
  if (mb >= 1000) return `${(mb / 1000).toFixed(mb >= 10000 ? 0 : 1)} GB`
  return `${Math.round(mb)} MB`
}

export function sessionLengthsLabel(item) {
  const lengths = Array.isArray(item?.sessionLengths) ? item.sessionLengths : []
  const clean = lengths
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n > 0)
  if (!clean.length) return null
  return clean.map((n) => `${n}m`).join(', ')
}

export function modesLabel(item) {
  const modes = Array.isArray(item?.modes) ? item.modes.filter(Boolean) : []
  if (!modes.length) return null
  return modes
    .map((m) => String(m).replace(/_/g, ' '))
    .map((m) => m.charAt(0).toUpperCase() + m.slice(1))
    .join(', ')
}

export function catalogLabel(item) {
  return isProprietary(item) ? 'In-House / Proprietary' : 'Bandit Catalog'
}

export function versionLabel(item) {
  if (item?.version == null || item.version === '') return null
  return `v${item.version}`
}

/** A missing cover or a rejected placeholder host is not key art. */
export function isRejectedCover(url) {
  const value = String(url || '').trim()
  if (!value) return true
  return /placehold\.co/i.test(value)
}

/** Branded fallback art for a title whose cover is missing. */
export function genreFallback(item) {
  const text = [
    ...(Array.isArray(item?.tags) ? item.tags : []),
    item?.mediaCategory,
    item?.name,
  ].join(' ').toLowerCase()
  if (/fitness|interval|train|sprint/.test(text)) {
    return { key: 'fitness', gradient: 'linear-gradient(145deg, #102033 0%, #0e7490 58%, #c2410c 130%)' }
  }
  if (/horror|haunt|dark/.test(text)) {
    return { key: 'horror', gradient: 'linear-gradient(160deg, #14081c 0%, #4c1d95 68%, #111827 100%)' }
  }
  if (/urban|city/.test(text)) {
    return { key: 'urban', gradient: 'linear-gradient(145deg, #0f172a 0%, #334155 62%, #b45309 130%)' }
  }
  if (/trail|nature|scenic|forest|alpine/.test(text)) {
    return { key: 'trail', gradient: 'linear-gradient(160deg, #052e16 0%, #166534 58%, #0e7490 120%)' }
  }
  return { key: 'experience', gradient: 'linear-gradient(145deg, #0f172a 0%, #1e293b 64%, #b45309 140%)' }
}

/** True when demoVideo is an optional playable trailer (not a static image placeholder). */
export function isPlayableDemo(url) {
  const value = String(url || '').trim()
  if (!value) return false
  if (value.startsWith('data:video')) return true
  if (/placehold\.co/i.test(value)) return false
  if (/\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(value)) return false
  if (/\.(mp4|webm|ogg|m4v)(\?|$)/i.test(value)) return true
  if (value.startsWith('blob:')) return true
  // Signed CDN / object URLs without a file extension still count when they are not images.
  return /^https?:\/\//i.test(value)
}

/** Demo catalog ratings used when the cloud row has not been rated yet. */
const DEMO_PUBLIC_RATINGS = {
  'media-demo-001': { ratingCount: 312, averageRating: 4.8 },
  'media-demo-002': { ratingCount: 148, averageRating: 4.4 },
  'media-haunted-horrors': { ratingCount: 89, averageRating: 4.1 },
  'media-new-york-2070': { ratingCount: 2, averageRating: 5 },
}

export function withDemoPublicRatings(item) {
  if (!item?.mediaId) return item
  const count = Number(item.ratingCount) || 0
  if (count > 0 || item.displayAverageRating != null || item.averageRating != null) {
    return item
  }
  const demo = DEMO_PUBLIC_RATINGS[item.mediaId]
  if (!demo) return item
  const showStars = demo.ratingCount >= MIN_PUBLIC_RATING_COUNT
  return {
    ...item,
    ratingCount: demo.ratingCount,
    averageRating: demo.averageRating,
    displayAverageRating: showStars ? demo.averageRating : null,
    ratingBadge: showStars ? 'rated' : 'new',
  }
}

export function publicRating(item) {
  const rated = withDemoPublicRatings(item || {})
  const count = Number(rated.ratingCount) || 0
  let average = null
  if (rated.displayAverageRating != null && Number.isFinite(Number(rated.displayAverageRating))) {
    average = Number(rated.displayAverageRating)
  } else if (rated.averageRating != null && Number.isFinite(Number(rated.averageRating))) {
    average = Number(Number(rated.averageRating).toFixed(1))
  } else if (rated.ratingSum != null && count > 0 && Number.isFinite(Number(rated.ratingSum))) {
    average = Number((Number(rated.ratingSum) / count).toFixed(1))
  }
  const showStars = average != null && count >= MIN_PUBLIC_RATING_COUNT
  return {
    showStars,
    average: showStars ? average : null,
    count,
    badge: showStars ? 'rated' : (rated.ratingBadge || 'new'),
  }
}

export function matchesMediaSearch(item, search) {
  const q = String(search || '').trim().toLowerCase()
  if (!q) return true
  const hay = [
    item.name,
    item.description,
    item.mediaId,
    item.simulationMode,
    item.ageRating,
    item.intensityLevel,
    ...(Array.isArray(item.tags) ? item.tags : []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return hay.includes(q)
}
