import React, { useEffect, useRef, useState } from 'react'
import { Box, Button, CircularProgress, Stack, Typography } from '@mui/material'
import { MODEL_VIEWER_PRESENTATION, MODEL_VIEWER_STYLE } from '../../../../components/cloud/modelViewerDefaults'
import { readCachedGlb, writeCachedGlb } from '../glbCache'

const PRESETS = [
  { id: 'iso', label: 'Isometric', orbit: '45deg 55deg 105%' },
  { id: 'top', label: 'Top-Down', orbit: '0deg 0deg 130%' },
  { id: 'side', label: 'Side Profile', orbit: '90deg 80deg 110%' },
  { id: 'reset', label: 'Reset View', orbit: '0deg 75deg auto' },
]

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export default function TreadmillViewer({ modelId, revision, src }) {
  const viewerRef = useRef(null)
  const [url, setUrl] = useState('')
  const [viewerReady, setViewerReady] = useState(false)
  const [webgl, setWebgl] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [modelLoaded, setModelLoaded] = useState(false)
  const [loadProgress, setLoadProgress] = useState(0)
  const [note, setNote] = useState('')
  const cacheKey = `${modelId || 'unknown'}::${revision || 'current'}`

  useEffect(() => {
    setWebgl(webglAvailable())
  }, [])

  useEffect(() => {
    let cancelled = false
    let objectUrl = ''
    const applyBlob = (blob) => {
      if (!blob || cancelled) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
      setNote('')
      setModelLoaded(false)
      setLoadProgress(0)
    }
    ;(async () => {
      setFetching(true)
      const cached = await readCachedGlb(cacheKey)
      if (!cancelled && cached) applyBlob(cached)
      if (!src) {
        if (!cancelled && !cached) setNote('GLB not exported for this model yet.')
        if (!cancelled) setFetching(false)
        return
      }
      try {
        const response = await fetch(src)
        if (!response.ok) throw new Error(String(response.status))
        const blob = await response.blob()
        if (cancelled) return
        await writeCachedGlb(cacheKey, blob)
        if (objectUrl) URL.revokeObjectURL(objectUrl)
        applyBlob(blob)
      } catch {
        if (!cancelled && !cached) setNote('GLB not exported for this model yet.')
      } finally {
        if (!cancelled) setFetching(false)
      }
    })()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [cacheKey, src])

  useEffect(() => {
    if (!url || !webgl) {
      setViewerReady(false)
      return undefined
    }
    let cancelled = false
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
  }, [url, webgl])

  useEffect(() => {
    const el = viewerRef.current
    if (!el || !viewerReady || !url) return undefined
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
  }, [viewerReady, url])

  const setOrbit = (orbit) => {
    const el = viewerRef.current
    if (!el) return
    el.cameraOrbit = orbit
    el.jumpCameraToGoal?.()
  }

  const showViewer = Boolean(url && webgl && viewerReady)
  const showLoading = showViewer ? !modelLoaded : (fetching || Boolean(url && webgl && !viewerReady))

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }} data-testid="treadmill-viewer">
      <Box sx={{ flex: 1, minHeight: 240, position: 'relative', bgcolor: '#12161a', borderRadius: 1, overflow: 'hidden' }}>
        {showViewer ? (
          <model-viewer
            ref={viewerRef}
            src={url}
            alt={modelId || 'Treadmill'}
            {...MODEL_VIEWER_PRESENTATION}
            camera-orbit="0deg 75deg auto"
            style={MODEL_VIEWER_STYLE}
            data-testid="treadmill-model-viewer"
          />
        ) : null}

        {showLoading ? (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.25,
              bgcolor: showViewer ? 'rgba(18,22,26,0.72)' : '#12161a',
              px: 3,
              pointerEvents: 'none',
            }}
            data-testid="treadmill-model-loading"
          >
            <CircularProgress
              variant={loadProgress > 0 && showViewer ? 'determinate' : 'indeterminate'}
              value={loadProgress}
              size={40}
              sx={{ color: '#00e5ff' }}
            />
            <Typography variant="body2" sx={{ color: '#9aa' }} textAlign="center">
              {!webgl
                ? '3D preview needs WebGL.'
                : showViewer
                  ? (loadProgress > 0 ? `Loading model ${loadProgress}%` : 'Loading model…')
                  : (fetching ? 'Downloading model…' : 'Loading 3D viewer…')}
            </Typography>
          </Box>
        ) : null}

        {!showViewer && !showLoading ? (
          <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', px: 3 }} data-testid="treadmill-model-empty">
            <Typography variant="body2" color="text.secondary" textAlign="center">
              {note || 'GLB not exported for this model yet.'}
            </Typography>
          </Box>
        ) : null}
      </Box>
      <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
        {PRESETS.map((preset) => (
          <Button
            key={preset.id}
            size="small"
            variant="outlined"
            disabled={!url || !modelLoaded}
            onClick={() => setOrbit(preset.orbit)}
            data-testid={`treadmill-camera-${preset.id}`}
            sx={{ color: '#ddd', borderColor: 'rgba(255,255,255,0.25)' }}
          >
            {preset.label}
          </Button>
        ))}
      </Stack>
    </Box>
  )
}
