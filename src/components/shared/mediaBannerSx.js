/**
 * Media banners stay a static 16:9 landscape frame.
 * The frame owns the ratio. Do not set a height on it; a definite height
 * overrides aspect-ratio and stretches the banner.
 */
export const MEDIA_BANNER_ASPECT = '16 / 9'

/** Outer frame that owns the fixed 16:9 ratio. */
export const MEDIA_BANNER_FRAME_SX = {
  position: 'relative',
  width: '100%',
  aspectRatio: MEDIA_BANNER_ASPECT,
  overflow: 'hidden',
  bgcolor: 'background.default',
}

/**
 * Fill the frame without changing its aspect ratio.
 * Use with absolute positioning inside MEDIA_BANNER_FRAME_SX.
 */
export const MEDIA_BANNER_MEDIA_SX = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  objectPosition: 'center',
  display: 'block',
}

/** Convenience sx for a single img/CardMedia that must stay 16:9. */
export const MEDIA_BANNER_SX = {
  width: '100%',
  aspectRatio: MEDIA_BANNER_ASPECT,
  objectFit: 'cover',
  objectPosition: 'center',
  display: 'block',
  borderRadius: 1,
  bgcolor: 'background.default',
}
