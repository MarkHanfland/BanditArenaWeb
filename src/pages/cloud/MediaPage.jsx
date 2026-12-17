import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  CardMedia,
  Checkbox,
  Chip,
  CircularProgress,
  Collapse,
  Drawer,
  FormControlLabel,
  FormGroup,
  Grid,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import BoltIcon from '@mui/icons-material/Bolt'
import LocationCityIcon from '@mui/icons-material/LocationCity'
import NightlightIcon from '@mui/icons-material/Nightlight'
import SportsEsportsIcon from '@mui/icons-material/SportsEsports'
import StarRateIcon from '@mui/icons-material/StarRate'
import TerrainIcon from '@mui/icons-material/Terrain'
import PageScaffold from '../../components/shared/PageScaffold'
import { MEDIA_BANNER_SX } from '../../components/shared/mediaBannerSx'
import { genreFallback, isPlayableDemo, isRejectedCover } from '../../components/shared/mediaPresentation'
import {
  createMediaAssetUploadToken,
  createContentUploadToken,
  deleteMedia,
  getOperatorMe,
  listMedia,
  getVenue,
  listVenues,
  listVenueMediaLibrary,
  patchMediaStatus,
  patchVenue,
  addVenueMedia,
  patchVenueMediaLibrary,
  publishMedia,
  putFeaturedMedia,
  republishMedia,
  unpublishMedia,
  updateMedia,
} from '../../api/cloud'
import { cloudCapabilities } from '../../auth/rolePermissions'
import { useAuth } from '../../auth/useAuth'
import { usePlayerSession } from '../../session/PlayerSessionContext'
import { useVenue } from '../../session/VenueContext'
import ManageVenuesDialog, { venueCountLabel } from './ManageVenuesDialog'
import { useConsoleChrome } from '../../session/ConsoleChrome'

function formatPackageSize(mb) {
  const n = Number(mb)
  if (!Number.isFinite(n) || n <= 0) return null
  if (n >= 1024) return `${(n / 1024).toFixed(1)} GB`
  return `${Math.round(n)} MB`
}

function playerModeLabel(item) {
  const max = Number(item.maxPlayers) || 1
  const modes = Array.isArray(item.modes) ? item.modes : []
  if (max > 1 || modes.some((m) => m && m !== 'solo')) return 'Group'
  return 'Solo'
}

function intensityLabel(level) {
  if (!level) return null
  return String(level).charAt(0).toUpperCase() + String(level).slice(1)
}

function usd(n) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n || 0)
}

function catalogPriceLabel(item) {
  const raw = item?.pricePerMinute
  const price = Number(raw)
  if (raw == null || raw === '' || !Number.isFinite(price) || price === 0) return 'Free'
  return `${usd(price)}/min`
}

function scopeBadge(item, customerName) {
  const proprietary = Boolean(item?.proprietary || item?.ownerOrgId || item?.visibility === 'private')
  if (!proprietary) return 'Bandit catalog'
  return `Proprietary · ${customerName || 'This customer'}`
}

const CATALOG_STATUS_CHOICES = [
  { value: 'draft', label: 'Draft' },
  { value: 'coming_soon', label: 'Coming Soon' },
  { value: 'prototype', label: 'Prototype' },
  { value: 'published', label: 'Published' },
]

const emptyDraft = {
  name: '',
  description: '',
  version: 1,
  tags: '',
  image: '',
  demoVideo: '',
  objectKey: '',
  pricePerMinute: 0.1,
  visibility: 'public',
  ownerOrgId: '',
  ageRating: '8+',
  intensityLevel: 'moderate',
  recommendedDurationMin: 30,
  themeParkMinutes: '',
  packageSizeMb: '',
  minPlayers: 1,
  maxPlayers: 1,
  modes: ['solo'],
  supportedProfiles: ['booking'],
  isFeatured: false,
  featuredPriority: 0,
  sha256: '',
  sdkHeartbeat: null,
  catalogStatus: 'draft',
  testMedia: false,
  simulationMode: 'deterministic',
  deterministicConfig: 'Default',
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })
}

function readImageSize(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error('The banner image could not be read'))
    img.src = src
  })
}

const BANNER_ASPECT_ERROR = 'A media banner must be 16:9 aspect ratio'

const CATALOG_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'coming_soon', label: 'Coming Soon' },
  { value: 'prototype', label: 'Prototype' },
  { value: 'published', label: 'Published' },
]

const PROFILE_OPTIONS = [
  { id: 'booking', label: 'Booking' },
  { id: 'theme_park', label: 'Theme Park' },
  { id: 'training', label: 'Training' },
  { id: 'home', label: 'Home' },
]

const MODE_OPTIONS = [
  { id: 'solo', label: 'Solo' },
  { id: 'same_site', label: 'Same Site' },
  { id: 'cross_site', label: 'Cross Site' },
  { id: 'mixed_computer', label: 'Mixed Computer' },
]

function modesFromItem(modes) {
  const raw = Array.isArray(modes) ? modes : String(modes || 'solo').split(',')
  const allowed = new Set(MODE_OPTIONS.map((mode) => mode.id))
  const next = raw.map((mode) => String(mode || '').trim()).filter((mode) => allowed.has(mode))
  return next.length ? next : ['solo']
}

function isPlaceholderUrl(url) {
  return /placehold\.co/i.test(String(url || ''))
}

function displayAssetUrl(url) {
  const value = String(url || '').trim()
  if (!value || isPlaceholderUrl(value)) return ''
  return value
}

function stageGateReadiness(draft) {
  const hash = String(draft?.sha256 || '').toLowerCase()
  const beat = draft?.sdkHeartbeat
  const beatHash = String(beat?.packageHash || '').toLowerCase()
  const passed = Boolean(hash && beat?.passedAt && beatHash === hash)
  if (passed) {
    return { passed: true, label: 'SDK Heartbeat: Passed for current hash', color: 'success' }
  }
  if (!/^[0-9a-f]{64}$/.test(hash)) {
    return { passed: false, label: 'Blocked for Published: Missing package hash & SDK heartbeat', color: 'warning' }
  }
  return { passed: false, label: 'Blocked for Published: Missing SDK heartbeat', color: 'warning' }
}

async function sha256Hex(file) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function isSixteenByNine(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return false
  const ratio = Math.round((width / height) * 10) / 10
  const target = Math.round((16 / 9) * 10) / 10
  return ratio === target
}

function catalogStatusOf(item) {
  if (item?.catalogStatus) return item.catalogStatus
  return item?.published === false ? 'draft' : 'published'
}

/** A title that fails FR-SW-CAT-003 cannot stay Published on the card. */
function displayedCatalogStatus(item) {
  const status = catalogStatusOf(item)
  if (status === 'published' && !stageGateReadiness(item).passed) return 'draft'
  return status
}

const CATALOG_CARD_GRID_SX = {
  display: 'grid',
  width: '100%',
  maxWidth: { xs: 380, md: 776, lg: 1172 },
  gridTemplateColumns: {
    xs: 'minmax(0, 1fr)',
    md: 'repeat(2, minmax(0, 1fr))',
    lg: 'repeat(3, minmax(0, 1fr))',
  },
  gap: 2,
  alignItems: 'stretch',
}

function isProprietaryItem(item) {
  return Boolean(item?.proprietary || item?.locallyRegistered || item?.ownerOrgId || item?.visibility === 'private')
}

function isUnpublishedItem(item) {
  if (!item) return false
  if (item.unpublishedAt) return true
  return (item.unpublishScopes || []).some((scope) => scope.scope === 'all' && scope.version == null)
}

function bayProgressLabel(installStatus) {
  if (installStatus === 'ready') return 'Hash Verified'
  if (installStatus === 'staging') return 'Downloading'
  if (installStatus === 'failed') return 'Failed — Retry'
  return 'Not installed'
}

const KNOWN_BANNERS = {
  'media-demo-001': 'https://play.banditarena.com/media-banners/AlpineTrailRun.png',
  'media-haunted-horrors': 'https://play.banditarena.com/media-banners/HauntedHorrors.png',
  'media-new-york-2070': 'https://play.banditarena.com/media-banners/NewYork2070.png',
}

const KNOWN_BANNERS_BY_NAME = {
  'alpine trail run': KNOWN_BANNERS['media-demo-001'],
  'haunted horrors': KNOWN_BANNERS['media-haunted-horrors'],
  'new york 2070': KNOWN_BANNERS['media-new-york-2070'],
}

function bannerForItem(item) {
  const image = item?.image || item?.cover || ''
  if (image && !isRejectedCover(image)) return image
  if (KNOWN_BANNERS[item?.mediaId]) return KNOWN_BANNERS[item.mediaId]
  const name = String(item?.name || '').trim().toLowerCase()
  return KNOWN_BANNERS_BY_NAME[name] || ''
}

const READONLY_META_SX = {
  '& .MuiInputBase-root': {
    bgcolor: 'rgba(255,255,255,0.04)',
  },
  '& .MuiOutlinedInput-notchedOutline': {
    borderColor: 'rgba(255,255,255,0.16)',
  },
  '& .MuiInputBase-input': {
    color: 'text.secondary',
    cursor: 'default',
    WebkitTextFillColor: 'unset',
  },
}

const GENRE_ICONS = {
  fitness: BoltIcon,
  horror: NightlightIcon,
  urban: LocationCityIcon,
  trail: TerrainIcon,
  experience: SportsEsportsIcon,
}

const SESSION_LENGTHS = [30, 60, 90, 120]

function CoverArt({ item, image }) {
  if (image && !isRejectedCover(image)) {
    return (
      <CardMedia
        component="img"
        image={image}
        alt={item.name}
        sx={{ ...MEDIA_BANNER_SX, borderRadius: 0 }}
      />
    )
  }
  const genre = genreFallback(item)
  const Icon = GENRE_ICONS[genre.key] || SportsEsportsIcon
  return (
    <Box
      data-testid={`cover-fallback-${item.mediaId}`}
      sx={{
        ...MEDIA_BANNER_SX,
        borderRadius: 0,
        background: genre.gradient,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#f8fafc',
      }}
    >
      <Icon sx={{ fontSize: 52, opacity: 0.92 }} />
    </Box>
  )
}

function supportsThemePark(item) {
  const profiles = item?.supportedProfiles
  if (Array.isArray(profiles)) return profiles.includes('theme_park')
  return /alpine trail run/i.test(item?.name || '')
}

async function uploadAsset(mediaId, assetType, file, size) {
  const localPreviewUrl = URL.createObjectURL(file)
  const { data, error } = await createMediaAssetUploadToken(mediaId, {
    assetType,
    contentType: file.type || (assetType === 'demoVideo' ? 'video/mp4' : 'image/jpeg'),
    fileName: file.name,
    ...(assetType === 'image' && size ? { imageWidth: size.width, imageHeight: size.height } : {}),
  })
  if (!error && data?.uploadUrl && data.source === 's3') {
    const put = await fetch(data.uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type || data.contentType || 'application/octet-stream' },
    })
    if (!put.ok) {
      URL.revokeObjectURL(localPreviewUrl)
      throw new Error(`Asset upload failed (${put.status})`)
    }
    // Persist object key only — API mints GetObject URLs for display (no multi-MB data URLs).
    return {
      previewUrl: localPreviewUrl,
      objectKey: data.objectKey,
      persistInlinePreview: false,
    }
  }
  // Alpha / no bucket: persist preview as data URL on the media record.
  const dataUrl = await readFileAsDataUrl(file)
  URL.revokeObjectURL(localPreviewUrl)
  return {
    previewUrl: dataUrl,
    objectKey: data?.objectKey || null,
    persistInlinePreview: true,
  }
}

/** SW-057: mint content upload-token and PUT the VR package (.pak) to private S3. */
async function uploadContentPackage(mediaId, file, version) {
  const { data, error } = await createContentUploadToken(mediaId, {
    version: version || 1,
    fileName: file.name,
  })
  if (error) throw new Error(error)
  if (!data?.objectKey) throw new Error('Upload token missing objectKey')

  if (data.uploadUrl && data.source === 's3') {
    const put = await fetch(data.uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': data.contentType || 'application/octet-stream' },
    })
    if (!put.ok) {
      throw new Error(`Content package upload failed (${put.status})`)
    }
  } else if (data.source !== 'placeholder') {
    throw new Error('Content package storage is not configured')
  }

  return {
    objectKey: data.objectKey,
    version: data.version || version || 1,
    source: data.source || 'unknown',
  }
}

export default function MediaPage({ mode = 'library' } = {}) {
  const catalogMode = mode === 'catalog'
  const chrome = useConsoleChrome()
  const customerName = chrome.operator?.name || ''
  const { user } = useAuth()
  const caps = cloudCapabilities(user)
  const canOpenCatalog = caps.accountOwner
  const catalogReadOnly = Boolean(caps.billingAdmin && !caps.accountOwner)
  const lockOwnerOrg = Boolean(caps.accountOwner && !caps.cloudAdmin)
  const [callerOrgId, setCallerOrgId] = useState('')
  const venueCtx = useVenue()
  const venueId = venueCtx?.venueId || ''
  const policyProfile = venueCtx?.venue?.policyProfile || 'booking'
  const { selectedMediaId, setSelectedMediaId, sessionActive, loadMedia: refreshSessionMedia } =
    usePlayerSession()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [media, setMedia] = useState([])
  const [library, setLibrary] = useState([])
  const [libraryFilter, setLibraryFilter] = useState('all')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [message, setMessage] = useState('')
  const [messageSeverity, setMessageSeverity] = useState('success')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState('')
  const imageInputRef = useRef(null)
  const imageBaselineRef = useRef('')
  const statusBaselineRef = useRef('draft')
  const videoInputRef = useRef(null)
  const packageInputRef = useRef(null)
  const [tab, setTab] = useState('catalog')
  const [machines, setMachines] = useState([])
  const [lockedMediaId, setLockedMediaId] = useState('')
  const [themeParkMinutes, setThemeParkMinutes] = useState('')
  const [featuredIds, setFeaturedIds] = useState([])
  const [openBays, setOpenBays] = useState({})
  const [bayRows, setBayRows] = useState({})
  const [pricingMode, setPricingMode] = useState('flat_slot')
  const [venueEditor, setVenueEditor] = useState(null)
  const [venueDraft, setVenueDraft] = useState(null)
  const [venueSaving, setVenueSaving] = useState(false)
  const [orgVenues, setOrgVenues] = useState([])
  const [venueAccess, setVenueAccess] = useState({})
  const [venueManager, setVenueManager] = useState(null)

  const loadCatalog = useCallback(async () => {
    setLoading(true)
    const [{ data, error: apiError }, libraryRes] = await Promise.all([
      listMedia(),
      venueId ? listVenueMediaLibrary(venueId) : Promise.resolve({ data: null, error: null }),
    ])
    if (apiError) {
      setError(apiError)
    } else {
      setMedia(data?.media || [])
      setError('')
    }
    if (!libraryRes.error) {
      setLibrary(libraryRes.data?.titles || [])
    }
    setLoading(false)
  }, [venueId])

  useEffect(() => {
    loadCatalog()
  }, [loadCatalog])

  useEffect(() => {
    if (!catalogMode && !lockOwnerOrg) return undefined
    let cancelled = false
    getOperatorMe().then((result) => {
      if (cancelled) return
      const operator = result.data?.operator || result.data || {}
      setCallerOrgId(operator.operatorId || '')
    })
    return () => { cancelled = true }
  }, [catalogMode, lockOwnerOrg])

  useEffect(() => {
    if (!venueId) return undefined
    let cancelled = false
    getVenue(venueId).then((result) => {
      if (cancelled) return
      const venue = result.data?.venue || result.data || {}
      setMachines(Array.isArray(venue.machines) ? venue.machines : [])
      setLockedMediaId(venue.lockedMediaId || '')
      setThemeParkMinutes(venue.themeParkMinutes ?? '')
      setFeaturedIds(Array.isArray(venue.featuredMediaIds) ? venue.featuredMediaIds : [])
      setPricingMode(venue.mediaLibraryPricingMode === 'per_title' ? 'per_title' : 'flat_slot')
    })
    return () => { cancelled = true }
  }, [venueId])

  useEffect(() => {
    if (!catalogMode) return undefined
    let cancelled = false
    ;(async () => {
      const listed = await listVenues()
      const venues = listed.data?.venues || []
      if (cancelled) return
      setOrgVenues(venues)
      const entries = await Promise.all(venues.map(async (venue) => {
        const lib = await listVenueMediaLibrary(venue.venueId)
        const allowed = {}
        for (const title of lib.data?.titles || []) {
          allowed[title.mediaId] = { permitted: true, enabled: title.enabled === true }
        }
        return [venue.venueId, allowed]
      }))
      if (!cancelled) setVenueAccess(Object.fromEntries(entries))
    })()
    return () => { cancelled = true }
  }, [catalogMode])

  const openCreate = () => {
    imageBaselineRef.current = ''
    statusBaselineRef.current = 'draft'
    setEditingId(null)
    setDraft({
      ...emptyDraft,
      ownerOrgId: lockOwnerOrg ? callerOrgId : '',
      visibility: lockOwnerOrg ? 'private' : 'public',
    })
    if (catalogMode) setTab('catalog')
    setEditorOpen(true)
  }

  const openEdit = (item) => {
    const image = displayAssetUrl(item.image || item.cover || '')
    const status = displayedCatalogStatus(item)
    imageBaselineRef.current = image
    statusBaselineRef.current = catalogStatusOf(item)
    setEditingId(item.mediaId)
    const profiles = Array.isArray(item.supportedProfiles) ? item.supportedProfiles : []
    setDraft({
      name: item.name || '',
      description: item.description || '',
      version: item.version || 1,
      tags: Array.isArray(item.tags) ? item.tags.join(', ') : '',
      image,
      demoVideo: displayAssetUrl(item.demoVideo || ''),
      objectKey: item.objectKey || '',
      pricePerMinute: item.pricePerMinute ?? 0.1,
      visibility: item.visibility || (item.ownerOrgId ? 'private' : 'public'),
      ownerOrgId: item.ownerOrgId || (lockOwnerOrg && !item.mediaId ? callerOrgId : ''),
      ageRating: item.ageRating || '8+',
      intensityLevel: item.intensityLevel || 'moderate',
      recommendedDurationMin: item.recommendedDurationMin ?? 30,
      themeParkMinutes: profiles.includes('theme_park') ? (item.themeParkMinutes ?? '') : '',
      packageSizeMb: item.packageSizeMb ?? '',
      sha256: item.sha256 || item.packageSha256 || '',
      sdkHeartbeat: item.sdkHeartbeat || null,
      minPlayers: item.minPlayers ?? 1,
      maxPlayers: item.maxPlayers ?? 1,
      modes: modesFromItem(item.modes),
      supportedProfiles: profiles,
      isFeatured: Boolean(item.isFeatured),
      featuredPriority: item.featuredPriority ?? 0,
      catalogStatus: status,
      capabilities: Array.isArray(item.capabilities) ? item.capabilities : [],
      testMedia: Boolean(item.testMedia),
      simulationMode: item.simulationMode || 'deterministic',
      deterministicConfig: item.deterministicConfig || 'Default',
    })
    if (catalogMode) setTab('catalog')
    setEditorOpen(true)
  }

  const buildPayload = () => ({
    name: draft.name.trim(),
    description: draft.description,
    version: Number(draft.version) || 1,
    tags: draft.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    image: displayAssetUrl(draft.image),
    demoVideo: displayAssetUrl(draft.demoVideo),
    objectKey: draft.objectKey || undefined,
    sha256: draft.sha256 || undefined,
    pricePerMinute: draft.pricePerMinute,
    visibility: lockOwnerOrg && !editingId ? 'private' : (draft.visibility || 'public'),
    ownerOrgId: lockOwnerOrg && !editingId
      ? (callerOrgId || null)
      : (draft.ownerOrgId?.trim() || null),
    ageRating: draft.ageRating || '8+',
    intensityLevel: draft.intensityLevel || 'moderate',
    recommendedDurationMin: Number(draft.recommendedDurationMin) || null,
    themeParkMinutes: (draft.supportedProfiles || []).includes('theme_park') && draft.themeParkMinutes !== ''
      ? Number(draft.themeParkMinutes)
      : null,
    packageSizeMb: draft.packageSizeMb === '' ? null : Number(draft.packageSizeMb),
    supportedProfiles: draft.supportedProfiles || [],
    isFeatured: Boolean(draft.isFeatured),
    featuredPriority: draft.isFeatured ? Number(draft.featuredPriority) || 0 : 0,
    minPlayers: Number(draft.minPlayers) || 1,
    maxPlayers: Number(draft.maxPlayers) || 1,
    modes: modesFromItem(draft.modes),
    testMedia: draft.testMedia,
    capabilities: draft.testMedia ? ['simulation'] : (draft.capabilities || []),
    simulationMode: draft.testMedia ? draft.simulationMode : undefined,
    deterministicConfig:
      draft.testMedia && draft.simulationMode === 'deterministic'
        ? draft.deterministicConfig
        : undefined,
  })

  const handleSave = async () => {
    if (!draft.name.trim()) {
      setMessageSeverity('error')
      setMessage('Name is required')
      return
    }
    setSaving(true)
    setMessage('')
    const payload = buildPayload()
    const image = payload.image
    if (image && image !== imageBaselineRef.current) {
      try {
        const size = await readImageSize(image)
        if (!isSixteenByNine(size.width, size.height)) {
          throw new Error(BANNER_ASPECT_ERROR)
        }
        payload.imageWidth = size.width
        payload.imageHeight = size.height
      } catch (err) {
        setSaving(false)
        setMessageSeverity('error')
        setMessage(err.message || BANNER_ASPECT_ERROR)
        return
      }
    } else if (image) {
      delete payload.image
    } else {
      payload.image = ''
    }
    const result = editingId
      ? await updateMedia(editingId, payload)
      : await publishMedia({ ...payload, published: false })
    if (result.error) {
      setSaving(false)
      setMessageSeverity('error')
      setMessage(result.error)
      return
    }
    const mediaId = editingId || result.data?.media?.mediaId
    const nextStatus = displayedCatalogStatus(draft)
    if (mediaId && nextStatus !== statusBaselineRef.current) {
      const statusResult = await patchMediaStatus(mediaId, nextStatus)
      if (statusResult.error) {
        setSaving(false)
        setEditingId(mediaId)
        setMessageSeverity('error')
        setMessage(statusResult.error)
        return
      }
      statusBaselineRef.current = nextStatus
    }
    setSaving(false)
    setEditorOpen(false)
    setMessageSeverity('success')
    setMessage(editingId ? `Updated ${result.data?.media?.name}` : `Created ${result.data?.media?.name}`)
    await loadCatalog()
    if (refreshSessionMedia) await refreshSessionMedia()
  }

  const handleUpload = async (assetType, file) => {
    if (!file) return
    setUploading(assetType)
    setMessage('')
    try {
      let size = null
      if (assetType === 'image') {
        const url = URL.createObjectURL(file)
        try {
          size = await readImageSize(url)
        } finally {
          URL.revokeObjectURL(url)
        }
        if (!isSixteenByNine(size.width, size.height)) {
          throw new Error(BANNER_ASPECT_ERROR)
        }
      }
      let mediaId = editingId
      if (!mediaId) {
        if (!draft.name.trim()) {
          throw new Error('Save a name first, or create the title before uploading assets')
        }
        const created = await publishMedia({
          ...buildPayload(),
          published: false,
        })
        if (created.error) throw new Error(created.error)
        mediaId = created.data?.media?.mediaId
        setEditingId(mediaId)
      }
      const uploaded = await uploadAsset(mediaId, assetType, file, size)
      const patch =
        assetType === 'image'
          ? {
              ...(uploaded.objectKey ? { imageObjectKey: uploaded.objectKey } : {}),
              ...(uploaded.persistInlinePreview ? { image: uploaded.previewUrl } : {}),
              imageWidth: size.width,
              imageHeight: size.height,
            }
          : {
              ...(uploaded.objectKey ? { demoVideoObjectKey: uploaded.objectKey } : {}),
              ...(uploaded.persistInlinePreview ? { demoVideo: uploaded.previewUrl } : {}),
            }
      if (!uploaded.objectKey && !uploaded.persistInlinePreview) {
        throw new Error('Upload succeeded but no object key was returned')
      }
      const updated = await updateMedia(mediaId, patch)
      if (updated.error) throw new Error(updated.error)
      const displayUrl =
        (assetType === 'image'
          ? updated.data?.media?.image || updated.data?.media?.cover
          : updated.data?.media?.demoVideo) || uploaded.previewUrl
      setDraft((prev) => ({ ...prev, [assetType]: displayUrl }))
      if (assetType === 'image') imageBaselineRef.current = displayUrl
      setMessageSeverity('success')
      setMessage(`${assetType === 'image' ? 'Image' : 'Demo video'} uploaded`)
      await loadCatalog()
      if (refreshSessionMedia) await refreshSessionMedia()
    } catch (err) {
      setMessageSeverity('error')
      setMessage(err.message || 'Upload failed')
    } finally {
      setUploading('')
    }
  }

  const handlePackageUpload = async (file) => {
    if (!file) return
    setUploading('package')
    setMessage('')
    try {
      let mediaId = editingId
      if (!mediaId) {
        if (!draft.name.trim()) {
          throw new Error('Save a name first, or create the title before uploading a package')
        }
        const created = await publishMedia({
          ...buildPayload(),
          published: false,
        })
        if (created.error) throw new Error(created.error)
        mediaId = created.data?.media?.mediaId
        setEditingId(mediaId)
      }
      const uploaded = await uploadContentPackage(mediaId, file, Number(draft.version) || 1)
      const sha256 = await sha256Hex(file)
      const packageSizeMb = Number((file.size / (1024 * 1024)).toFixed(2))
      const updated = await updateMedia(mediaId, {
        objectKey: uploaded.objectKey,
        version: uploaded.version,
        sha256,
        packageSizeMb,
      })
      if (updated.error) throw new Error(updated.error)
      setDraft((prev) => ({
        ...prev,
        objectKey: uploaded.objectKey,
        version: uploaded.version,
        sha256,
        packageSizeMb,
        sdkHeartbeat: null,
      }))
      setMessageSeverity('success')
      setMessage(
        uploaded.source === 's3'
          ? `Content package uploaded (${uploaded.objectKey})`
          : `Package key registered (${uploaded.objectKey}); set BANDIT_CONTENT_BUCKET for S3 PutObject`,
      )
      await loadCatalog()
      if (refreshSessionMedia) await refreshSessionMedia()
    } catch (err) {
      setMessageSeverity('error')
      setMessage(err.message || 'Package upload failed')
    } finally {
      setUploading('')
    }
  }

  const handleUnpublish = async (item) => {
    const { error: apiError } = await unpublishMedia(item.mediaId)
    if (apiError) {
      setMessageSeverity('error')
      setMessage(apiError)
      return
    }
    setMessageSeverity('success')
    setMessage(`Unpublished ${item.name}`)
    await loadCatalog()
    if (refreshSessionMedia) await refreshSessionMedia()
  }

  const handlePublish = async (item) => {
    const { error: apiError } = await republishMedia(item.mediaId)
    if (apiError) {
      setMessageSeverity('error')
      setMessage(apiError)
      return
    }
    setMessageSeverity('success')
    setMessage(`Published ${item.name}`)
    await loadCatalog()
    if (refreshSessionMedia) await refreshSessionMedia()
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete “${item.name}”? This cannot be undone.`)) return
    const { error: apiError } = await deleteMedia(item.mediaId)
    if (apiError) {
      setMessageSeverity('error')
      setMessage(apiError)
      return
    }
    if (selectedMediaId === item.mediaId) {
      setSelectedMediaId('')
    }
    setMessageSeverity('success')
    setMessage(`Deleted ${item.name}`)
    await loadCatalog()
    if (refreshSessionMedia) await refreshSessionMedia()
  }

  const withdrawButtons = (item, { venueProprietary = false, adminCatalog = false, ownerCatalog = false } = {}) => {
    const mayWithdraw = (venueProprietary && caps.venueAdmin && isProprietaryItem(item))
      || (adminCatalog && caps.cloudAdmin)
      || (ownerCatalog && caps.accountOwner && isProprietaryItem(item) && !catalogReadOnly)
    if (!mayWithdraw) return null
    if (isUnpublishedItem(item)) {
      return (
        <Button
          size="small"
          color="error"
          variant="outlined"
          data-testid={`delete-media-${item.mediaId}`}
          onClick={() => handleDelete(item)}
        >
          Delete
        </Button>
      )
    }
    return (
      <Button
        size="small"
        variant="outlined"
        data-testid={`unpublish-media-${item.mediaId}`}
        onClick={() => handleUnpublish(item)}
      >
        Unpublish
      </Button>
    )
  }

  const mediaById = useMemo(
    () => Object.fromEntries((media || []).map((item) => [item.mediaId, item])),
    [media],
  )

  const experienceCards = useMemo(() => {
    if (catalogMode) {
      return (media || []).map((item) => ({
        ...item,
        proprietary: Boolean(item.locallyRegistered || item.ownerOrgId || item.visibility === 'private'),
        enabled: item.published !== false,
        venuePrice: null,
        pinnedToDevices: false,
        stagingLabel: null,
        catalogLabel: (item.locallyRegistered || item.ownerOrgId || item.visibility === 'private')
          ? 'Proprietary'
          : 'Bandit Catalog',
      }))
    }
    const fromLibrary = (library || []).map((entry) => {
      const catalog = mediaById[entry.mediaId] || {}
      return {
        ...catalog,
        ...entry,
        name: entry.name || catalog.name,
        image: entry.image || catalog.image || catalog.cover,
        proprietary: entry.proprietary ?? Boolean(entry.locallyRegistered || entry.ownerOrgId || entry.visibility === 'private' || catalog.locallyRegistered || catalog.ownerOrgId || catalog.visibility === 'private'),
        unpublishedAt: catalog.unpublishedAt || entry.unpublishedAt || null,
        unpublishScopes: catalog.unpublishScopes || entry.unpublishScopes || [],
        catalogStatus: catalog.catalogStatus || entry.catalogStatus,
        displayAverageRating: entry.displayAverageRating ?? catalog.displayAverageRating ?? null,
        ratingCount: entry.ratingCount ?? catalog.ratingCount ?? 0,
        ratingBadge: entry.ratingBadge ?? catalog.ratingBadge ?? 'new',
      }
    })
    if (fromLibrary.length) return fromLibrary
    return (media || []).map((item) => ({
      ...item,
      proprietary: Boolean(item.locallyRegistered || item.ownerOrgId || item.visibility === 'private'),
      enabled: item.published !== false,
      venuePrice: null,
      pinnedToDevices: false,
      stagingLabel: 'Not Pinned',
      catalogLabel: (item.locallyRegistered || item.ownerOrgId || item.visibility === 'private')
        ? 'Proprietary'
        : 'Bandit Catalog',
    }))
  }, [catalogMode, library, media, mediaById])

  const filteredCards = useMemo(() => {
    if (libraryFilter === 'bandit') return experienceCards.filter((item) => !item.proprietary)
    if (libraryFilter === 'proprietary') return experienceCards.filter((item) => item.proprietary)
    if (libraryFilter === 'enabled') return experienceCards.filter((item) => item.enabled === true)
    return experienceCards
  }, [experienceCards, libraryFilter])

  const filterCounts = useMemo(() => ({
    all: experienceCards.length,
    bandit: experienceCards.filter((item) => !item.proprietary).length,
    proprietary: experienceCards.filter((item) => item.proprietary).length,
    enabled: experienceCards.filter((item) => item.enabled === true).length,
  }), [experienceCards])

  const toggleMenuEnabled = async (item, enabled) => {
    if (!venueId || !item.mediaId || catalogReadOnly) return
    if (!enabled && lockedMediaId && lockedMediaId === item.mediaId) {
      setMessageSeverity('error')
      setMessage('Choose another locked ride before hiding this title (TITLE_LOCKED_FOR_THEME_PARK)')
      return
    }
    const inLibrary = library.some((row) => row.mediaId === item.mediaId)
    const result = enabled && !inLibrary
      ? await addVenueMedia(venueId, item.mediaId, { enabled: true })
      : await patchVenueMediaLibrary(venueId, item.mediaId, { enabled })
    if (result.error) {
      setMessageSeverity('error')
      setMessage(result.error)
      return
    }
    setLibrary((current) => {
      const next = current.filter((row) => row.mediaId !== item.mediaId)
      return [...next, { ...(current.find((row) => row.mediaId === item.mediaId) || item), enabled }]
    })
  }

  const canEditCatalogItem = (item) => {
    if (catalogReadOnly) return false
    if (caps.cloudAdmin) return true
    return Boolean(item?.ownerOrgId)
  }

  const canManageVenues = Boolean(caps.accountOwner && !catalogReadOnly)
  const permittedVenueCount = (mediaId) => orgVenues.filter(
    (venue) => venueAccess[venue.venueId]?.[mediaId]?.permitted,
  ).length
  const applyVenueSave = (mediaId, venueIds) => {
    const nextIds = new Set(venueIds)
    setVenueAccess((current) => {
      const next = {}
      for (const venue of orgVenues) {
        const prior = current[venue.venueId]?.[mediaId]
        const row = { ...(current[venue.venueId] || {}) }
        if (nextIds.has(venue.venueId)) {
          row[mediaId] = {
            permitted: true,
            enabled: prior?.permitted ? prior.enabled === true : true,
          }
        } else {
          delete row[mediaId]
        }
        next[venue.venueId] = row
      }
      return next
    })
  }

  const changeCatalogStatus = async (item, catalogStatus) => {
    if (catalogStatus === 'published' && !stageGateReadiness(item).passed) {
      setMessageSeverity('warning')
      setMessage(stageGateReadiness(item).label)
      return
    }
    const { error: apiError } = await patchMediaStatus(item.mediaId, catalogStatus)
    if (apiError) {
      setMessageSeverity('error')
      setMessage(apiError)
      return
    }
    setMedia((current) => current.map((row) => (
      row.mediaId === item.mediaId
        ? { ...row, catalogStatus, published: catalogStatus === 'published' }
        : row
    )))
  }

  const saveRideLock = async () => {
    if (!venueId || !lockedMediaId) return
    const title = experienceCards.find((item) => item.mediaId === lockedMediaId)
    if (!title || title.enabled !== true || !supportsThemePark(title)) {
      setMessageSeverity('error')
      setMessage('The locked ride must be enabled and include theme_park')
      return
    }
    const { error: apiError } = await patchVenue(venueId, {
      lockedMediaId,
      themeParkMinutes: themeParkMinutes === '' ? null : Number(themeParkMinutes),
    })
    if (apiError) {
      setMessageSeverity('error')
      setMessage(apiError)
      return
    }
    setMessageSeverity('success')
    setMessage('Theme-park ride lock saved')
  }

  const toggleFeatured = async (item) => {
    if (!venueId || policyProfile !== 'booking') return
    const next = featuredIds.includes(item.mediaId)
      ? featuredIds.filter((id) => id !== item.mediaId)
      : [...featuredIds, item.mediaId]
    const { data, error: apiError } = await putFeaturedMedia(venueId, next)
    if (apiError) {
      setMessageSeverity('error')
      setMessage(apiError)
      return
    }
    setFeaturedIds(data?.featuredMediaIds || next)
  }

  const openVenueSettings = (item) => {
    const lengths = Array.isArray(item.sessionLengths) && item.sessionLengths.length
      ? item.sessionLengths.map(Number)
      : [...SESSION_LENGTHS]
    const deviceIds = Array.isArray(item.enabledDeviceIds) ? item.enabledDeviceIds : []
    setVenueEditor(item)
    setVenueDraft({
      enabled: item.enabled === true,
      venuePrice: item.venuePrice ?? '',
      sessionLengths: lengths,
      allBays: deviceIds.length === 0,
      enabledDeviceIds: deviceIds,
      pinnedToDevices: item.pinnedToDevices === true,
      featured: featuredIds.includes(item.mediaId),
      lockRide: lockedMediaId === item.mediaId,
      themeParkMinutes: lockedMediaId === item.mediaId
        ? (themeParkMinutes || item.themeParkMinutes || '')
        : (item.themeParkMinutes || ''),
    })
  }

  const saveVenueSettings = async () => {
    if (!venueId || !venueEditor || !venueDraft) return
    setVenueSaving(true)
    setMessage('')
    const mediaId = venueEditor.mediaId
    const inLibrary = library.some((row) => row.mediaId === mediaId)
    const payload = {
      enabled: venueDraft.enabled,
      sessionLengths: venueDraft.sessionLengths,
      enabledDeviceIds: venueDraft.allBays ? [] : venueDraft.enabledDeviceIds,
      pinnedToDevices: venueDraft.pinnedToDevices,
    }
    if (pricingMode === 'per_title') {
      payload.venuePrice = venueDraft.venuePrice === '' ? null : Number(venueDraft.venuePrice)
    }
    const saved = inLibrary
      ? await patchVenueMediaLibrary(venueId, mediaId, payload)
      : await addVenueMedia(venueId, mediaId, payload)
    if (saved.error) {
      setVenueSaving(false)
      setMessageSeverity('error')
      setMessage(saved.error)
      return
    }
    if (policyProfile === 'booking' && venueDraft.featured && !venueDraft.enabled) {
      setVenueSaving(false)
      setMessageSeverity('error')
      setMessage('A featured title must be enabled')
      return
    }
    if (policyProfile === 'booking') {
      const nextFeatured = venueDraft.featured
        ? (featuredIds.includes(mediaId) ? featuredIds : [...featuredIds, mediaId])
        : featuredIds.filter((id) => id !== mediaId)
      if (nextFeatured.join() !== featuredIds.join()) {
        const featured = await putFeaturedMedia(venueId, nextFeatured)
        if (featured.error) {
          setVenueSaving(false)
          setMessageSeverity('error')
          setMessage(featured.error)
          return
        }
        setFeaturedIds(featured.data?.featuredMediaIds || nextFeatured)
      }
    }
    if (policyProfile === 'theme_park') {
      const minutes = venueDraft.themeParkMinutes === '' ? null : Number(venueDraft.themeParkMinutes)
      const ride = await patchVenue(venueId, venueDraft.lockRide
        ? { lockedMediaId: mediaId, themeParkMinutes: minutes }
        : (lockedMediaId === mediaId ? { lockedMediaId: '', themeParkMinutes: minutes } : { themeParkMinutes: minutes }))
      if (ride.error) {
        setVenueSaving(false)
        setMessageSeverity('error')
        setMessage(ride.error)
        return
      }
      if (venueDraft.lockRide) setLockedMediaId(mediaId)
      else if (lockedMediaId === mediaId) setLockedMediaId('')
      setThemeParkMinutes(venueDraft.themeParkMinutes)
    }
    setLibrary((current) => {
      const rest = current.filter((row) => row.mediaId !== mediaId)
      return [...rest, {
        ...(current.find((row) => row.mediaId === mediaId) || venueEditor),
        ...payload,
        enabled: venueDraft.enabled,
      }]
    })
    setVenueSaving(false)
    setVenueEditor(null)
    setVenueDraft(null)
    setMessageSeverity('success')
    setMessage(`Venue menu updated for ${venueEditor.name}`)
    await loadCatalog()
  }

  const preCacheEnabled = async () => {
    if (!venueId) return
    const enabled = experienceCards.filter((item) => item.enabled === true)
    const results = await Promise.all(enabled.map((item) => (
      patchVenueMediaLibrary(venueId, item.mediaId, { pinnedToDevices: true })
    )))
    const failed = results.find((result) => result.error)
    if (failed?.error) {
      setMessageSeverity('error')
      setMessage(failed.error)
      return
    }
    setMessageSeverity('success')
    setMessage('Pre-cache queued on idle bays. Operating sessions keep running.')
    await loadCatalog()
  }

  const toggleBays = async (item) => {
    const open = !openBays[item.mediaId]
    setOpenBays((current) => ({ ...current, [item.mediaId]: open }))
    if (!open || !venueId || bayRows[item.mediaId]) return
    const rows = await Promise.all((machines || []).map(async (machine) => {
      const instanceId = machine.instanceId
      const operating = machine.dispatchState === 'in_cycle' || machine.dispatchState === 'operating' || machine.status === 'OPERATING'
      if (!instanceId) {
        return { name: machine.displayName || 'Bay', status: 'Not installed', operating }
      }
      const listed = await listVenueMediaLibrary(venueId, { deviceId: instanceId })
      const match = (listed.data?.titles || []).find((title) => title.mediaId === item.mediaId)
      return {
        name: machine.displayName || instanceId,
        instanceId,
        status: operating ? 'Session in progress' : bayProgressLabel(match?.installStatus),
        hash: item.objectKey || item.version || '',
        size: formatPackageSize(item.packageSizeMb),
      }
    }))
    setBayRows((current) => ({ ...current, [item.mediaId]: rows }))
  }

  const gate = stageGateReadiness(draft)
  const themeParkSelected = (draft.supportedProfiles || []).includes('theme_park')
  const banditCatalogLocked = Boolean(lockOwnerOrg && editingId && !String(draft.ownerOrgId || '').trim())
  const detailOpen = Boolean(editorOpen && catalogMode && !catalogReadOnly)
  const ownerHelper = lockOwnerOrg
    ? (editingId && !draft.ownerOrgId
      ? 'Bandit catalog titles have no owner. Only a Cloud Administrator can set one.'
      : 'Locked to your own account.')
    : 'Leave blank for a Bandit catalog title. Set an account ID for a private title.'

  return (
    <PageScaffold
      title={detailOpen ? (editingId ? 'Edit media' : 'Create media') : (catalogMode ? 'Media Catalog' : 'Experience Library')}
      category="Cloud"
      description={detailOpen
        ? ''
        : (catalogMode
          ? 'Upload proprietary titles for this customer, and manage which Bandit titles it licenses.'
          : 'Choose which licensed titles are active at this venue, and check whether each machine has the package.')}
      onBack={detailOpen ? () => { if (!saving) setEditorOpen(false) } : null}
      backLabel="Back to Media Catalog"
      backTestId="media-editor-back"
      actions={detailOpen ? (
        <>
          <Button type="button" onClick={() => setEditorOpen(false)} disabled={saving}>Cancel</Button>
          <Button
            type="submit"
            form="media-editor-form"
            variant="contained"
            disabled={saving || !draft.name.trim() || banditCatalogLocked}
            data-testid="media-editor-save"
          >
            {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create'}
          </Button>
        </>
      ) : (catalogMode && !catalogReadOnly && tab === 'catalog' ? (
        <Button variant="contained" onClick={openCreate} data-testid="create-media">
          + Upload Proprietary Title
        </Button>
      ) : null)}
    >
      {loading && tab === 'catalog' && <CircularProgress size={24} />}
      {error && tab === 'catalog' && <Alert severity="error">{error}</Alert>}
      {message && (
        <Alert severity={messageSeverity} sx={{ mb: 2 }} onClose={() => setMessage('')}>
          {message}
        </Alert>
      )}
      {!detailOpen ? <Tabs
        value={tab}
        onChange={(_, v) => { setTab(v); setEditorOpen(false) }}
        sx={{ mb: 2 }}
      >
        <Tab
          label={catalogMode ? 'Proprietary Titles' : 'Experience Library'}
          value="catalog"
          data-testid={catalogMode ? 'media-tab-titles' : 'media-tab-catalog'}
        />
        {catalogMode ? <Tab label="Bandit Storefront & Licenses" value="licenses" data-testid="media-tab-licenses" /> : null}
      </Tabs> : null}
      {!loading && !error && tab === 'catalog' && !editorOpen && (
        <Stack spacing={2}>
          {!catalogMode && canOpenCatalog ? (
            <Button
              variant="text"
              onClick={() => window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: 'media-catalog' }))}
              data-testid="open-media-catalog"
              sx={{ alignSelf: 'flex-start', px: 0 }}
            >
              Manage licenses & custom uploads in Admin Center Media Catalog →
            </Button>
          ) : null}
          {!catalogMode ? (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
              <Button
                variant="contained"
                onClick={preCacheEnabled}
                disabled={!venueId}
                data-testid="precache-enabled-bays"
              >
                Pre-Cache on All Enabled Bays
              </Button>
              <Typography variant="body2" color="text.secondary">
                Queues the package on idle bays and leaves an operating session running.
              </Typography>
            </Stack>
          ) : null}
          {!catalogMode && policyProfile === 'theme_park' ? (
            <Stack
              spacing={1.5}
              data-testid="theme-park-lock"
              sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}
            >
              <Typography variant="subtitle1">Theme-park ride lock</Typography>
              <Typography variant="body2" color="text.secondary">
                Defaults to Alpine Trail Run. The title must be enabled and list theme_park.
              </Typography>
              <TextField
                select
                label="Locked ride"
                size="small"
                value={lockedMediaId}
                onChange={(e) => setLockedMediaId(e.target.value)}
                inputProps={{ 'data-testid': 'theme-park-locked-title' }}
              >
                <MenuItem value="">Select a ride</MenuItem>
                {experienceCards.filter((item) => item.enabled === true && supportsThemePark(item)).map((item) => (
                  <MenuItem key={item.mediaId} value={item.mediaId}>{item.name}</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Theme park minutes"
                type="number"
                size="small"
                value={themeParkMinutes}
                onChange={(e) => setThemeParkMinutes(e.target.value)}
                inputProps={{ min: 1, max: 30, 'data-testid': 'theme-park-minutes' }}
              />
              <Button variant="outlined" onClick={saveRideLock} data-testid="save-theme-park-lock">
                Save ride lock
              </Button>
            </Stack>
          ) : null}
          {catalogMode ? null : (
          <ToggleButtonGroup
            exclusive
            size="small"
            value={libraryFilter}
            onChange={(_, value) => { if (value) setLibraryFilter(value) }}
            data-testid="experience-library-filters"
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 0.75,
              width: '100%',
              '& .MuiToggleButtonGroup-grouped': {
                borderRadius: '6px !important',
                border: '1px solid',
                borderColor: 'divider !important',
                m: 0,
                flex: { xs: '1 1 auto', md: '0 0 auto' },
                minHeight: 40,
              },
            }}
          >
            <ToggleButton value="all">All Titles ({filterCounts.all})</ToggleButton>
            <ToggleButton value="bandit">Bandit Catalog ({filterCounts.bandit})</ToggleButton>
            <ToggleButton value="proprietary">Proprietary ({filterCounts.proprietary})</ToggleButton>
            <ToggleButton value="enabled">Enabled on Menu ({filterCounts.enabled})</ToggleButton>
          </ToggleButtonGroup>
          )}
          <Box sx={catalogMode ? CATALOG_CARD_GRID_SX : { display: 'contents' }}>
          <Grid container spacing={catalogMode ? 0 : { xs: 1.5, md: 2 }} sx={catalogMode ? { display: 'contents' } : undefined}>
            {(catalogMode ? experienceCards.filter((item) => item.proprietary || item.ownerOrgId || item.visibility === 'private') : filteredCards).map((item) => {
              const image = bannerForItem(item)
              const selected = policyProfile === 'theme_park' && item.mediaId === selectedMediaId
              const sizeLabel = formatPackageSize(item.packageSizeMb)
              const duration = item.recommendedDurationMin
                ? `${item.recommendedDurationMin}m`
                : null
              const royaltyLabel = catalogMode
                ? (item.royaltyEligible === false || item.royaltyMetered === false
                  ? 'Royalty: Exempt'
                  : (item.pricePerMinute != null ? `Royalty: ${usd(item.pricePerMinute)}/m` : null))
                : null
              const featuredRank = featuredIds.indexOf(item.mediaId)
              const priceLabel = item.venuePrice == null
                ? 'Included'
                : `${usd(item.venuePrice)} / session`
              return (
                <Grid item xs={12} sm={6} lg={4} key={item.mediaId} sx={catalogMode ? { width: '100%', maxWidth: 380, minWidth: 0 } : undefined}>
                  <Card
                    variant="outlined"
                    sx={{
                      height: '100%',
                      width: '100%',
                      maxWidth: catalogMode ? 380 : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      minWidth: 0,
                      borderColor: selected ? 'primary.main' : undefined,
                      borderWidth: selected ? 2 : 1,
                    }}
                    data-testid={`experience-card-${item.mediaId}`}
                  >
                    <CoverArt item={item} image={image} />
                    <CardContent sx={{ flex: 1, minWidth: 0 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1} sx={{ mb: 0.75 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2, minWidth: 0, overflowWrap: 'anywhere' }}>
                          {item.name}
                        </Typography>
                        <Stack direction="row" spacing={1} alignItems="center" sx={{ flexShrink: 0 }}>
                          {item.displayAverageRating != null ? (
                            <Stack direction="row" spacing={0.25} alignItems="center" sx={{ color: '#f5c518' }}>
                              {catalogMode ? null : <StarRateIcon sx={{ fontSize: 18 }} />}
                              <Typography variant="body2" sx={{ fontWeight: 700, color: '#f5c518', whiteSpace: 'nowrap' }} data-testid={`media-rating-${item.mediaId}`}>
                                {catalogMode
                                  ? `${item.displayAverageRating.toFixed(1)} ★`
                                  : item.displayAverageRating.toFixed(1)}
                              </Typography>
                            </Stack>
                          ) : (
                            <Chip size="small" label="New" variant="outlined" />
                          )}
                          {catalogMode ? (
                            <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }} data-testid={`media-price-${item.mediaId}`}>
                              {catalogPriceLabel(item)}
                            </Typography>
                          ) : null}
                          {!catalogMode && item.displayAverageRating != null ? (
                            <Typography variant="caption" color="text.secondary">
                              ({item.ratingCount || 0})
                            </Typography>
                          ) : null}
                        </Stack>
                      </Stack>
                      {catalogMode ? (
                        <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.5 }}>
                          <Chip
                            size="small"
                            color={item.proprietary ? 'secondary' : 'default'}
                            label={scopeBadge(item, customerName)}
                            data-testid={`media-scope-${item.mediaId}`}
                          />
                          {isRejectedCover(image) ? (
                            <Chip size="small" color="warning" label="Cover missing" data-testid={`cover-missing-${item.mediaId}`} />
                          ) : null}
                          <Chip
                            size="small"
                            label={venueCountLabel(permittedVenueCount(item.mediaId), orgVenues.length)}
                            data-testid={`venue-count-${item.mediaId}`}
                          />
                          {!stageGateReadiness(item).passed ? (
                            <Chip
                              size="small"
                              color="warning"
                              variant="outlined"
                              label={stageGateReadiness(item).label}
                              data-testid={`stage-gate-${item.mediaId}`}
                            />
                          ) : null}
                        </Stack>
                      ) : (
                        <>
                          <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
                            <Chip
                              size="small"
                              label={item.catalogLabel || (item.proprietary ? 'Proprietary' : 'Bandit Catalog')}
                              color={item.proprietary ? 'secondary' : 'default'}
                            />
                            <Chip size="small" label={playerModeLabel(item)} variant="outlined" />
                            {item.ageRating ? <Chip size="small" label={item.ageRating} variant="outlined" /> : null}
                            {item.intensityLevel ? (
                              <Chip size="small" label={intensityLabel(item.intensityLevel)} variant="outlined" />
                            ) : null}
                          </Stack>
                          <Typography variant="body2" color="text.secondary">
                            {[duration, sizeLabel, royaltyLabel].filter(Boolean).join(' · ') || '—'}
                          </Typography>
                          {isUnpublishedItem(item) ? (
                            <Chip size="small" color="warning" label="unpublished" sx={{ mt: 1 }} data-testid={`unpublished-${item.mediaId}`} />
                          ) : null}
                        </>
                      )}
                      {catalogMode ? null : (
                        <Typography variant="body2" sx={{ mt: 1 }} data-testid={`bay-readiness-${item.mediaId}`}>
                          {`Ready on ${item.stagedDeviceCount || 0}/${item.deviceCount || machines.length || 0} bays`}
                        </Typography>
                      )}
                    </CardContent>
                    <CardActions sx={{ px: 2, pb: 2, pt: 0, flexWrap: catalogMode ? 'nowrap' : 'wrap', gap: 1, alignItems: catalogMode ? 'stretch' : 'center', flexDirection: catalogMode ? 'column' : 'row' }}>
                      {catalogMode ? null : (
                        <FormControlLabel
                          control={(
                            <Switch
                              size="small"
                              checked={item.enabled === true}
                              onChange={(e) => toggleMenuEnabled(item, e.target.checked)}
                              disabled={!venueId}
                              inputProps={{ 'data-testid': `menu-enabled-${item.mediaId}` }}
                            />
                          )}
                          label={item.enabled ? 'Menu Enabled' : 'Hidden'}
                        />
                      )}
                      {catalogMode ? null : (
                        <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 64 }}>
                          {priceLabel}
                        </Typography>
                      )}
                      {catalogMode ? null : (
                        <Typography
                          variant="body2"
                          color={String(item.stagingLabel || '').startsWith('Staged') ? 'primary' : 'text.secondary'}
                          sx={{ ml: 'auto' }}
                        >
                          {item.stagingLabel || (item.pinnedToDevices ? 'Pinned' : 'Not Pinned')}
                        </Typography>
                      )}
                      {catalogMode && canEditCatalogItem(item) ? (
                        <TextField
                          select
                          size="small"
                          label="Status"
                          value={displayedCatalogStatus(item)}
                          onChange={(e) => changeCatalogStatus(item, e.target.value)}
                          sx={{ minWidth: 150 }}
                          inputProps={{ 'data-testid': `catalog-status-select-${item.mediaId}` }}
                        >
                          {CATALOG_STATUS_CHOICES.map((choice) => (
                            <MenuItem
                              key={choice.value}
                              value={choice.value}
                              disabled={choice.value === 'published' && !stageGateReadiness(item).passed}
                            >
                              {choice.label}
                            </MenuItem>
                          ))}
                        </TextField>
                      ) : null}
                      {catalogMode ? (
                        <Stack direction="row" spacing={1} sx={{ flexWrap: 'nowrap' }}>
                          {canManageVenues ? (
                            <Button
                              size="small"
                              variant="outlined"
                              data-testid={`manage-venues-${item.mediaId}`}
                              onClick={() => setVenueManager({
                                ...mediaById[item.mediaId],
                                ...item,
                                image: bannerForItem({ ...mediaById[item.mediaId], ...item }) || item.image,
                              })}
                            >
                              Manage Venues
                            </Button>
                          ) : null}
                          {canEditCatalogItem(item) ? (
                            <Button
                              size="small"
                              variant="outlined"
                              data-testid={`edit-media-${item.mediaId}`}
                              onClick={() => openEdit({ ...mediaById[item.mediaId], ...item })}
                            >
                              Edit
                            </Button>
                          ) : null}
                        </Stack>
                      ) : null}
                      {!catalogMode ? withdrawButtons(item, { venueProprietary: true }) : null}
                      {!catalogMode ? (
                        <Button
                          size="small"
                          variant="outlined"
                          data-testid={`venue-settings-${item.mediaId}`}
                          onClick={() => openVenueSettings(item)}
                        >
                          Edit
                        </Button>
                      ) : null}
                      {!catalogMode && policyProfile === 'booking' ? (
                        <Button
                          size="small"
                          data-testid={`feature-media-${item.mediaId}`}
                          onClick={() => toggleFeatured(item)}
                        >
                          {featuredIds.includes(item.mediaId) ? 'Featured' : 'Feature at venue'}
                        </Button>
                      ) : null}
                      {!catalogMode ? (
                        <Button size="small" data-testid={`bay-details-${item.mediaId}`} onClick={() => toggleBays(item)}>
                          {openBays[item.mediaId] ? 'Hide bays' : 'Bay progress'}
                        </Button>
                      ) : null}
                      {!catalogMode && policyProfile === 'theme_park' ? (
                        <Button
                          size="small"
                          disabled={sessionActive || selected || item.enabled !== true}
                          onClick={() => setSelectedMediaId(item.mediaId)}
                        >
                          {selected ? 'Locked ride' : 'Set as venue ride'}
                        </Button>
                      ) : null}
                      {!catalogMode && policyProfile === 'booking' && featuredRank >= 0 ? (
                        <Typography variant="body2" sx={{ fontWeight: 700 }} data-testid={`featured-rank-${item.mediaId}`}>
                          {`Featured (#${featuredRank + 1})`}
                        </Typography>
                      ) : null}
                    </CardActions>
                    {!catalogMode ? (
                      <Collapse in={Boolean(openBays[item.mediaId])}>
                        <Stack spacing={0.5} sx={{ px: 2, pb: 2 }} data-testid={`bay-list-${item.mediaId}`}>
                          {(bayRows[item.mediaId] || []).length === 0 ? (
                            <Typography variant="body2" color="text.secondary">No bays are registered at this venue.</Typography>
                          ) : (bayRows[item.mediaId] || []).map((bay) => (
                            <Typography key={bay.instanceId || bay.name} variant="body2">
                              {`${bay.name} · ${bay.size || 'size unknown'} · ${bay.hash || 'no hash'} · ${bay.status}`}
                            </Typography>
                          ))}
                        </Stack>
                      </Collapse>
                    ) : null}
                  </Card>
                </Grid>
              )
            })}
          </Grid>
          </Box>
        </Stack>
      )}

      {catalogMode && tab === 'licenses' && !loading && !error && !editorOpen && (
        <Stack spacing={2} data-testid="media-licenses">
          <Typography variant="body2" color="text.secondary">
            {catalogReadOnly
              ? 'Licenses and venue access are shown for review. Changes stay with the Account Owner.'
              : 'Each Bandit title shows whether this customer is licensed to run it, and which venues may offer it. Global catalog fields stay with a Cloud Administrator.'}
          </Typography>
          <Box sx={CATALOG_CARD_GRID_SX}>
            {experienceCards.filter((item) => !(item.proprietary || item.ownerOrgId || item.visibility === 'private')).map((item) => {
              const licensed = item.entitled !== false
              return (
                <Card
                  key={item.mediaId}
                  variant="outlined"
                  sx={{ height: '100%', width: '100%', maxWidth: 380, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}
                    data-testid={`license-card-${item.mediaId}`}
                  >
                    <CoverArt item={item} image={bannerForItem(item)} />
                    <CardContent sx={{ flex: 1 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{item.name}</Typography>
                        <Chip
                          size="small"
                          color={licensed ? 'success' : 'default'}
                          variant={licensed ? 'filled' : 'outlined'}
                          label={licensed ? 'Licensed' : 'Available to License'}
                          data-testid={`license-status-${item.mediaId}`}
                        />
                      </Stack>
                      <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600, whiteSpace: 'nowrap' }} data-testid={`license-price-${item.mediaId}`}>
                        {catalogPriceLabel(item)}
                      </Typography>
                      <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.5 }}>
                        <Chip
                          size="small"
                          label={venueCountLabel(permittedVenueCount(item.mediaId), orgVenues.length)}
                          data-testid={`venue-count-${item.mediaId}`}
                        />
                      </Stack>
                      <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'nowrap' }}>
                        {canManageVenues ? (
                          <Button
                            size="small"
                            variant="outlined"
                            data-testid={`manage-venues-${item.mediaId}`}
                            onClick={() => setVenueManager({
                              ...mediaById[item.mediaId],
                              ...item,
                              entitled: item.entitled,
                              image: bannerForItem({ ...mediaById[item.mediaId], ...item }) || item.image,
                            })}
                          >
                            Manage Venues
                          </Button>
                        ) : null}
                        {caps.cloudAdmin ? (
                          <Button
                            size="small"
                            variant="outlined"
                            data-testid={`edit-media-${item.mediaId}`}
                            onClick={() => openEdit({ ...mediaById[item.mediaId], ...item })}
                          >
                            Edit
                          </Button>
                        ) : null}
                      </Stack>
                      {!licensed ? (
                        <Typography variant="caption" color="text.secondary">
                          This customer is not licensed for this title yet.
                        </Typography>
                      ) : null}
                      {isUnpublishedItem(item) ? (
                        <Chip size="small" color="warning" label="unpublished" sx={{ mt: 1 }} data-testid={`unpublished-${item.mediaId}`} />
                      ) : null}
                    </CardContent>
                  </Card>
              )
            })}
          </Box>
        </Stack>
      )}

      {editorOpen && catalogMode && !catalogReadOnly && (
                <Box
          component="form"
          data-testid="media-editor-form"
          onSubmit={(event) => {
            event.preventDefault()
            handleSave()
          }}
          id="media-editor-form"
          sx={{ maxWidth: '64rem', border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 2, overflow: 'hidden' }}
        >
          {banditCatalogLocked ? (
            <Alert severity="info" sx={{ mb: 2 }} data-testid="bandit-catalog-locked">
              Bandit catalog titles are edited by a Cloud Administrator.
            </Alert>
          ) : null}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.22fr) minmax(0, 1fr)' },
              gap: 3,
              alignItems: 'start',
              ...(banditCatalogLocked ? { pointerEvents: 'none', opacity: 0.72 } : {}),
            }}
          >
            <Stack spacing={2}>
              <Typography variant="subtitle2">Metadata and media</Typography>
              <TextField
                label="Name"
                fullWidth
                required
                name="media-title-name"
                autoComplete="off"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                inputProps={{ autoComplete: 'off' }}
              />
              <TextField
                label="Description"
                fullWidth
                multiline
                rows={2}
                name="media-title-description"
                autoComplete="off"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                inputProps={{ autoComplete: 'off' }}
              />
              <TextField
                label="Version"
                type="number"
                fullWidth
                name="media-title-version"
                autoComplete="off"
                value={draft.version}
                onChange={(e) => setDraft({ ...draft, version: parseInt(e.target.value, 10) || 1 })}
                inputProps={{ autoComplete: 'off' }}
              />
              <TextField
                label="Tags (comma-separated)"
                fullWidth
                name="media-title-tags"
                autoComplete="off"
                value={draft.tags}
                onChange={(e) => setDraft({ ...draft, tags: e.target.value })}
                inputProps={{ autoComplete: 'off' }}
              />
              <Typography variant="body2" color="text.secondary">16:9 cover</Typography>
              {bannerForItem({ ...draft, mediaId: editingId }) ? (
                <Box
                  component="img"
                  src={bannerForItem({ ...draft, mediaId: editingId })}
                  alt="Cover preview"
                  sx={MEDIA_BANNER_SX}
                />
              ) : (
                <Typography variant="body2" color="text.secondary">No cover uploaded</Typography>
              )}
              <Button
                variant="outlined"
                size="small"
                disabled={Boolean(uploading)}
                onClick={() => imageInputRef.current?.click()}
                data-testid="upload-media-image"
                sx={{ alignSelf: 'flex-start' }}
              >
                {uploading === 'image' ? 'Uploading…' : (draft.image ? 'Replace image' : 'Upload image')}
              </Button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                hidden
                data-testid="upload-media-image-input"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  handleUpload('image', file)
                }}
              />
              <Typography variant="body2" color="text.secondary">Demo video</Typography>
              {isPlayableDemo(draft.demoVideo) ? (
                <Box
                  component="video"
                  src={draft.demoVideo}
                  controls
                  data-testid="media-demo-preview"
                  sx={{ width: '100%', borderRadius: 1, bgcolor: 'black' }}
                />
              ) : (
                <Typography variant="body2" color="text.secondary" data-testid="media-demo-empty">
                  No trailer uploaded
                </Typography>
              )}
              <Button
                variant="outlined"
                size="small"
                disabled={Boolean(uploading)}
                onClick={() => videoInputRef.current?.click()}
                data-testid="upload-media-video"
                sx={{ alignSelf: 'flex-start' }}
              >
                {uploading === 'demoVideo' ? 'Uploading…' : 'Upload MP4'}
              </Button>
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,application/vnd.apple.mpegurl,.m3u8"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  handleUpload('demoVideo', file)
                }}
              />
              <Box
                data-testid="media-gameplay-rules"
                sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}
              >
                <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Gameplay and mode rules</Typography>
                <Stack spacing={2}>
                  <TextField
                    select
                    label="Age rating"
                    fullWidth
                    value={draft.ageRating}
                    onChange={(e) => setDraft({ ...draft, ageRating: e.target.value })}
                  >
                    <MenuItem value="8+">8+</MenuItem>
                    <MenuItem value="13+">13+</MenuItem>
                    <MenuItem value="18+">18+</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="Intensity"
                    fullWidth
                    value={draft.intensityLevel}
                    onChange={(e) => setDraft({ ...draft, intensityLevel: e.target.value })}
                  >
                    <MenuItem value="low">low</MenuItem>
                    <MenuItem value="moderate">moderate</MenuItem>
                    <MenuItem value="high">high</MenuItem>
                  </TextField>
                  <TextField
                    label="Recommended duration (minutes)"
                    type="number"
                    fullWidth
                    value={draft.recommendedDurationMin}
                    onChange={(e) => setDraft({ ...draft, recommendedDurationMin: e.target.value })}
                  />
                  <TextField
                    label="Min players"
                    type="number"
                    fullWidth
                    value={draft.minPlayers}
                    onChange={(e) => setDraft({ ...draft, minPlayers: e.target.value })}
                  />
                  <TextField
                    label="Max players"
                    type="number"
                    fullWidth
                    value={draft.maxPlayers}
                    onChange={(e) => setDraft({ ...draft, maxPlayers: e.target.value })}
                  />
                  <Typography variant="body2">Supported modes</Typography>
                  <FormGroup data-testid="media-supported-modes" sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                    {MODE_OPTIONS.map((mode) => (
                      <FormControlLabel
                        key={mode.id}
                        control={(
                          <Checkbox
                            checked={(draft.modes || []).includes(mode.id)}
                            onChange={() => setDraft((prev) => {
                              const current = modesFromItem(prev.modes)
                              const next = current.includes(mode.id)
                                ? current.filter((id) => id !== mode.id)
                                : [...current, mode.id]
                              return { ...prev, modes: next.length ? next : ['solo'] }
                            })}
                            inputProps={{ 'data-testid': `media-mode-${mode.id}` }}
                          />
                        )}
                        label={mode.label}
                      />
                    ))}
                  </FormGroup>
                </Stack>
              </Box>
            </Stack>
            <Stack spacing={2}>
              <Typography variant="subtitle2">Build, status, and rules</Typography>
              <TextField
                select
                label="Catalog status"
                value={displayedCatalogStatus(draft)}
                onChange={(e) => setDraft({ ...draft, catalogStatus: e.target.value })}
                sx={{ minWidth: 180, maxWidth: 280 }}
                inputProps={{ 'data-testid': 'media-catalog-status' }}
              >
                {CATALOG_STATUS_OPTIONS.map((option) => (
                  <MenuItem
                    key={option.value}
                    value={option.value}
                    disabled={option.value === 'published' && !gate.passed}
                  >
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
              <Chip
                size="small"
                color={gate.color}
                label={gate.label}
                data-testid="stage-gate-pill"
                sx={{
                  alignSelf: 'flex-start',
                  height: 'auto',
                  maxWidth: '100%',
                  '& .MuiChip-label': { whiteSpace: 'normal', display: 'block', py: 0.75 },
                }}
              />
              <Button
                variant="outlined"
                size="small"
                disabled={Boolean(uploading)}
                onClick={() => packageInputRef.current?.click()}
                data-testid="upload-content-package"
                sx={{ alignSelf: 'flex-start' }}
              >
                {uploading === 'package' ? 'Uploading…' : 'Upload content package'}
              </Button>
              <input
                ref={packageInputRef}
                type="file"
                accept=".pak,.zip,application/octet-stream"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  handlePackageUpload(file)
                }}
              />
              <TextField
                label="Content package object key"
                fullWidth
                value={draft.objectKey}
                placeholder="Set when a package is uploaded"
                sx={READONLY_META_SX}
                InputProps={{ readOnly: true }}
                inputProps={{ 'data-testid': 'media-object-key', readOnly: true }}
              />
              <TextField
                label="Package size (MB)"
                fullWidth
                value={draft.packageSizeMb}
                placeholder="Set when a package is uploaded"
                sx={READONLY_META_SX}
                InputProps={{ readOnly: true }}
                inputProps={{ 'data-testid': 'media-package-size', readOnly: true }}
              />
              <TextField
                label="SHA-256 hash"
                fullWidth
                value={draft.sha256}
                placeholder="Set when a package is uploaded"
                sx={READONLY_META_SX}
                InputProps={{ readOnly: true }}
                inputProps={{ 'data-testid': 'media-package-hash', readOnly: true, spellCheck: false }}
              />
              <TextField
                label="Price per minute"
                type="number"
                fullWidth
                value={draft.pricePerMinute}
                onChange={(e) => setDraft({ ...draft, pricePerMinute: parseFloat(e.target.value) || 0 })}
              />
              <TextField
                select
                label="Visibility"
                fullWidth
                value={draft.visibility}
                onChange={(e) => setDraft({ ...draft, visibility: e.target.value })}
                disabled={lockOwnerOrg && !editingId}
                inputProps={{ 'data-testid': 'media-visibility' }}
              >
                <MenuItem value="public">public</MenuItem>
                <MenuItem value="private">private</MenuItem>
              </TextField>
              <TextField
                label="Owner org id"
                fullWidth
                value={lockOwnerOrg && !editingId ? (callerOrgId || draft.ownerOrgId) : draft.ownerOrgId}
                onChange={(e) => setDraft({ ...draft, ownerOrgId: e.target.value })}
                disabled={lockOwnerOrg}
                helperText={ownerHelper}
                inputProps={{ autoComplete: 'off', 'data-testid': 'media-owner-org' }}
              />
              <FormControlLabel
                control={(
                  <Switch
                    checked={Boolean(draft.isFeatured)}
                    onChange={(e) => setDraft({ ...draft, isFeatured: e.target.checked })}
                    inputProps={{ 'data-testid': 'media-featured' }}
                  />
                )}
                label="Featured in catalog"
              />
              <TextField
                label="Featured priority"
                type="number"
                fullWidth
                value={draft.featuredPriority}
                disabled={!draft.isFeatured}
                onChange={(e) => setDraft({ ...draft, featuredPriority: e.target.value })}
                inputProps={{ 'data-testid': 'media-featured-priority' }}
              />
              <Typography variant="body2">Supported profiles</Typography>
              <FormGroup
                data-testid="media-supported-profiles"
                sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}
              >
                {PROFILE_OPTIONS.map((profile) => (
                  <FormControlLabel
                    key={profile.id}
                    control={(
                      <Checkbox
                        checked={(draft.supportedProfiles || []).includes(profile.id)}
                        onChange={() => setDraft((prev) => {
                          const current = prev.supportedProfiles || []
                          const next = current.includes(profile.id)
                            ? current.filter((id) => id !== profile.id)
                            : [...current, profile.id]
                          return {
                            ...prev,
                            supportedProfiles: next,
                            themeParkMinutes: next.includes('theme_park') ? prev.themeParkMinutes : '',
                          }
                        })}
                        inputProps={{ 'data-testid': `media-profile-${profile.id}` }}
                      />
                    )}
                    label={profile.label}
                  />
                ))}
              </FormGroup>
              {themeParkSelected ? (
                <TextField
                  label="Theme park length (minutes)"
                  type="number"
                  fullWidth
                  value={draft.themeParkMinutes}
                  onChange={(e) => setDraft({ ...draft, themeParkMinutes: e.target.value })}
                  helperText="Ride length for one player. Alpine Trail Run is 8."
                  inputProps={{ min: 1, max: 30, 'data-testid': 'media-theme-park-minutes' }}
                />
              ) : null}
              <FormControlLabel
                control={(
                  <Switch
                    checked={draft.testMedia}
                    onChange={(e) => setDraft({ ...draft, testMedia: e.target.checked })}
                  />
                )}
                label="Test media"
              />
              {draft.testMedia ? (
                <>
                  <TextField
                    select
                    label="Simulation mode"
                    fullWidth
                    value={draft.simulationMode}
                    onChange={(e) => setDraft({ ...draft, simulationMode: e.target.value })}
                  >
                    <MenuItem value="deterministic">deterministic</MenuItem>
                    <MenuItem value="random">random</MenuItem>
                    <MenuItem value="playback">playback</MenuItem>
                  </TextField>
                  {draft.simulationMode === 'deterministic' ? (
                    <TextField
                      select
                      label="Deterministic scene"
                      fullWidth
                      value={draft.deterministicConfig}
                      onChange={(e) => setDraft({ ...draft, deterministicConfig: e.target.value })}
                    >
                      <MenuItem value="Default">Default (Deterministic)</MenuItem>
                      <MenuItem value="Cut Scene">Cut Scene</MenuItem>
                      <MenuItem value="Falling Test">Fall Test</MenuItem>
                    </TextField>
                  ) : null}
                </>
              ) : null}
            </Stack>
          </Box>
          <Stack
            direction="row"
            spacing={1}
            justifyContent="flex-end"
            data-testid="media-editor-footer"
            sx={{
              mt: 2,
              mx: -2,
              mb: -2,
              py: 1.5,
              px: 2,
              bgcolor: '#161B22',
              borderTop: '1px solid #263042',
            }}
          >
            <Button type="button" onClick={() => setEditorOpen(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving || !draft.name.trim() || banditCatalogLocked}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create'}
            </Button>
          </Stack>
        </Box>
      )}
          <Drawer
        anchor="right"
        open={Boolean(venueEditor && venueDraft)}
        onClose={() => { if (!venueSaving) { setVenueEditor(null); setVenueDraft(null) } }}
        PaperProps={{ sx: { width: { xs: '100%', sm: 420 }, p: 2.5 } }}
      >
        {venueEditor && venueDraft ? (
          <Stack spacing={2} data-testid="venue-menu-settings">
            <Typography variant="h6">{venueEditor.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {venueEditor.description || 'Venue menu settings for this title.'}
            </Typography>
            <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
              {venueEditor.ageRating ? <Chip size="small" label={venueEditor.ageRating} /> : null}
              {venueEditor.intensityLevel ? <Chip size="small" label={intensityLabel(venueEditor.intensityLevel)} /> : null}
              <Chip size="small" label={venueEditor.catalogLabel || (venueEditor.proprietary ? 'Proprietary' : 'Bandit Catalog')} />
            </Stack>
            <FormControlLabel
              control={(
                <Switch
                  checked={venueDraft.enabled}
                  onChange={(e) => setVenueDraft({ ...venueDraft, enabled: e.target.checked })}
                  inputProps={{ 'data-testid': 'venue-menu-enabled' }}
                />
              )}
              label="Menu enabled"
            />
            {pricingMode === 'per_title' ? (
              <TextField
                label="Venue price override"
                type="number"
                value={venueDraft.venuePrice}
                onChange={(e) => setVenueDraft({ ...venueDraft, venuePrice: e.target.value })}
                helperText="Dollars per session"
                inputProps={{ 'data-testid': 'venue-price-override', step: '0.01' }}
              />
            ) : null}
            <Typography variant="body2">Allowed session lengths</Typography>
            <FormGroup>
              {SESSION_LENGTHS.map((minutes) => (
                <FormControlLabel
                  key={minutes}
                  control={(
                    <Checkbox
                      checked={venueDraft.sessionLengths.includes(minutes)}
                      onChange={() => setVenueDraft((prev) => {
                        const has = prev.sessionLengths.includes(minutes)
                        return {
                          ...prev,
                          sessionLengths: has
                            ? prev.sessionLengths.filter((value) => value !== minutes)
                            : [...prev.sessionLengths, minutes].sort((a, b) => a - b),
                        }
                      })}
                      inputProps={{ 'data-testid': `venue-length-${minutes}` }}
                    />
                  )}
                  label={`${minutes}m`}
                />
              ))}
            </FormGroup>
            <FormControlLabel
              control={(
                <Switch
                  checked={venueDraft.allBays}
                  onChange={(e) => setVenueDraft({ ...venueDraft, allBays: e.target.checked })}
                  inputProps={{ 'data-testid': 'venue-all-bays' }}
                />
              )}
              label="All venue bays"
            />
            {!venueDraft.allBays ? (
              <FormGroup>
                {machines.map((machine) => {
                  const id = machine.instanceId || machine.deviceId
                  return (
                    <FormControlLabel
                      key={id}
                      control={(
                        <Checkbox
                          checked={venueDraft.enabledDeviceIds.includes(id)}
                          onChange={() => setVenueDraft((prev) => {
                            const has = prev.enabledDeviceIds.includes(id)
                            return {
                              ...prev,
                              enabledDeviceIds: has
                                ? prev.enabledDeviceIds.filter((value) => value !== id)
                                : [...prev.enabledDeviceIds, id],
                            }
                          })}
                        />
                      )}
                      label={machine.displayName || machine.name || id}
                    />
                  )
                })}
              </FormGroup>
            ) : null}
            <FormControlLabel
              control={(
                <Switch
                  checked={venueDraft.pinnedToDevices}
                  onChange={(e) => setVenueDraft({ ...venueDraft, pinnedToDevices: e.target.checked })}
                  inputProps={{ 'data-testid': 'venue-pinned' }}
                />
              )}
              label="Pinned to devices"
            />
            {policyProfile === 'booking' ? (
              <FormControlLabel
                control={(
                  <Switch
                    checked={venueDraft.featured}
                    onChange={(e) => setVenueDraft({ ...venueDraft, featured: e.target.checked })}
                    inputProps={{ 'data-testid': 'venue-featured' }}
                  />
                )}
                label="Featured at this venue"
              />
            ) : null}
            {policyProfile === 'theme_park' ? (
              <>
                <FormControlLabel
                  control={(
                    <Switch
                      checked={venueDraft.lockRide}
                      onChange={(e) => setVenueDraft({ ...venueDraft, lockRide: e.target.checked })}
                      inputProps={{ 'data-testid': 'venue-lock-ride' }}
                    />
                  )}
                  label="Lock as active ride"
                />
                {venueDraft.lockRide ? (
                  <TextField
                    label="Theme park cycle length (minutes)"
                    type="number"
                    value={venueDraft.themeParkMinutes}
                    onChange={(e) => setVenueDraft({ ...venueDraft, themeParkMinutes: e.target.value })}
                    inputProps={{ min: 1, max: 30, 'data-testid': 'venue-theme-park-minutes' }}
                  />
                ) : null}
              </>
            ) : null}
            {canOpenCatalog ? (
              <Button
                variant="text"
                data-testid="open-catalog-from-venue"
                onClick={() => {
                  setVenueEditor(null)
                  setVenueDraft(null)
                  window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: 'media-catalog' }))
                }}
                sx={{ alignSelf: 'flex-start', px: 0 }}
              >
                Edit global catalog metadata in Media Catalog →
              </Button>
            ) : null}
            <Stack direction="row" spacing={1} justifyContent="flex-end">
              <Button onClick={() => { setVenueEditor(null); setVenueDraft(null) }} disabled={venueSaving}>Cancel</Button>
              <Button variant="contained" onClick={saveVenueSettings} disabled={venueSaving || !venueId} data-testid="save-venue-settings">
                {venueSaving ? 'Saving…' : 'Save'}
              </Button>
            </Stack>
          </Stack>
        ) : null}
      </Drawer>
      <ManageVenuesDialog
        open={Boolean(venueManager)}
        item={venueManager}
        venues={orgVenues}
        access={venueAccess}
        orgId={callerOrgId || orgVenues[0]?.operatorId || ''}
        onClose={() => setVenueManager(null)}
        onSaved={applyVenueSave}
      />
    </PageScaffold>
  )
}
