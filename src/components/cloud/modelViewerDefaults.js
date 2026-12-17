/**
 * Shared <model-viewer> presentation for machine GLBs.
 *
 * Lighting, not the renderer, is usually what makes models look cheap.
 * A real HDR environment map gives metals/specular plastics something to
 * reflect; the built-in "neutral" bake is intentionally flat and fast.
 *
 * HDR files live in public/environments/ (Poly Haven / model-viewer shared-assets).
 * We set environment-image only — not skybox-image — so the console keeps its
 * dark panel background while still getting photoreal IBL.
 */
export const MODEL_VIEWER_HDR = '/environments/aircraft_workshop_01_1k.hdr'

export const MODEL_VIEWER_PRESENTATION = {
  'environment-image': MODEL_VIEWER_HDR,
  exposure: '1.35',
  'shadow-intensity': '1',
  'shadow-softness': '1',
  'tone-mapping': 'neutral',
  'interaction-prompt': 'none',
  'touch-action': 'pan-y',
  'camera-controls': true,
}

export const MODEL_VIEWER_STYLE = {
  width: '100%',
  height: '100%',
  background: '#12161a',
  '--progress-bar-color': '#00e5ff',
  '--progress-bar-height': '3px',
}
