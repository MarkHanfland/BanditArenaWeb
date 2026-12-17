import React, { useEffect, useRef, useState } from 'react'
import { Box, CircularProgress, Typography } from '@mui/material'
import { MODEL_VIEWER_PRESENTATION, MODEL_VIEWER_STYLE } from './modelViewerDefaults'

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl') || canvas.getContext('webgl2'))
  } catch {
    return false
  }
}

/**
 * Staff register/workbench GLB preview (FR-SW-UI-013 / SW-097).
 * Loads @google/model-viewer only when a signed URL is present.
 */
export default function MachineGlbViewer({ src, label = 'Machine model', height = 180 }) {
  const viewerRef = useRef(null)
  const [viewerReady, setViewerReady] = useState(false)
  const [webgl, setWebgl] = useState(true)
  const [modelLoaded, setModelLoaded] = useState(false)
  const [loadProgress, setLoadProgress] = useState(0)

  useEffect(() => {
    setWebgl(webglAvailable())
  }, [])

  useEffect(() => {
    if (!src || !webgl) {
      setViewerReady(false)
      setModelLoaded(false)
      setLoadProgress(0)
      return undefined
    }
    let cancelled = false
    setModelLoaded(false)
    setLoadProgress(0)
    import('@google/model-viewer')
      .then(() => {
        if (!cancelled) setViewerReady(true)
      })
      .catch(() => {
        if (!cancelled) setViewerReady(false)
      })
    return () => {
      cancelled = true
    }
  }, [src, webgl])

  useEffect(() => {
    const el = viewerRef.current
    if (!el || !viewerReady || !src) return undefined
    const onProgress = (event) => {
      const value = Number(event?.detail?.totalProgress)
      if (Number.isFinite(value)) setLoadProgress(Math.round(value * 100))
      if (value >= 1) setModelLoaded(true)
    }
    const onLoad = () => {
      setLoadProgress(100)
      setModelLoaded(true)
    }
    el.addEventListener('progress', onProgress)
    el.addEventListener('load', onLoad)
    return () => {
      el.removeEventListener('progress', onProgress)
      el.removeEventListener('load', onLoad)
    }
  }, [viewerReady, src])

  if (!src) {
    return (
      <Box
        data-testid="machine-glb-placeholder"
        sx={{
          height,
          borderRadius: 1.5,
          border: '1px dashed rgba(255,255,255,0.2)',
          bgcolor: 'rgba(255,255,255,0.04)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: 2,
        }}
      >
        <Typography variant="caption" color="text.secondary" textAlign="center">
          No 3D model for this product. Provision still proceeds.
        </Typography>
      </Box>
    )
  }

  if (!webgl) {
    return (
      <Box
        data-testid="machine-glb-nowebgl"
        sx={{
          height,
          borderRadius: 1.5,
          bgcolor: 'rgba(255,255,255,0.04)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: 2,
        }}
      >
        <Typography variant="caption" color="text.secondary">
          3D preview unavailable (WebGL). Registration still proceeds.
        </Typography>
      </Box>
    )
  }

  if (!viewerReady) {
    return (
      <Box
        data-testid="machine-glb-loading-lib"
        sx={{
          height,
          borderRadius: 1.5,
          bgcolor: '#12161a',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1,
          px: 2,
        }}
      >
        <CircularProgress size={28} sx={{ color: '#00e5ff' }} />
        <Typography variant="caption" color="text.secondary">
          Loading 3D viewer…
        </Typography>
      </Box>
    )
  }

  return (
    <Box data-testid="machine-glb-viewer" sx={{ height, position: 'relative', borderRadius: 1.5, overflow: 'hidden', bgcolor: '#12161a' }}>
      <model-viewer
        ref={viewerRef}
        src={src}
        alt={label}
        {...MODEL_VIEWER_PRESENTATION}
        style={MODEL_VIEWER_STYLE}
      />
      {!modelLoaded ? (
        <Box
          data-testid="machine-glb-loading"
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1,
            bgcolor: 'rgba(18,22,26,0.72)',
            pointerEvents: 'none',
          }}
        >
          <CircularProgress
            variant={loadProgress > 0 ? 'determinate' : 'indeterminate'}
            value={loadProgress}
            size={36}
            sx={{ color: '#00e5ff' }}
          />
          <Typography variant="caption" sx={{ color: '#9aa' }}>
            {loadProgress > 0 ? `Loading model ${loadProgress}%` : 'Loading model…'}
          </Typography>
        </Box>
      ) : null}
    </Box>
  )
}
