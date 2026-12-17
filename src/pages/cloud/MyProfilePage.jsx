import React, { useEffect, useRef, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  Slider,
  Snackbar,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import PageScaffold from '../../components/shared/PageScaffold'
import { useAuth } from '../../auth/useAuth'
import { extractGroupsFromUser } from '../../auth/rolePermissions'
import { useVenue } from '../../session/VenueContext'
import {
  changeMyPassword,
  changeMyProvider,
  clearMyAvatar,
  getMyProfile,
  patchMyProfile,
  setMyAvatar,
  signOutMyOtherSessions,
  verifyMyEmail,
} from '../../api/cloud'
import { beginStaffSessionAdopt, endStaffSessionAdopt, rememberStaffSession } from '../../auth/staffSession'
import ProfileAvatar from './ProfileAvatar'

const ROLE_LABEL = {
  'bandit-cloud-admin': 'Cloud Administrator',
  'bandit-fleet-admin': 'Fleet Administrator',
  'bandit-account-owner': 'Account Owner',
  'bandit-billing-admin': 'Billing Admin',
  'bandit-venue-admin': 'Venue Administrator',
  'bandit-front-desk': 'Front Desk',
  'bandit-operator': 'Operator',
  'bandit-technician': 'Technician',
  'bandit-instructor': 'Instructor',
  'bandit-developer': 'Integration Developer',
  'bandit-org-admin': 'Organization Admin',
  'bandit-support': 'Support Agent',
}

const VENUE_SCOPED = new Set([
  'bandit-venue-admin',
  'bandit-front-desk',
  'bandit-operator',
  'bandit-technician',
  'bandit-instructor',
])

const STAFF_ADMIN = new Set([
  'bandit-cloud-admin',
  'bandit-account-owner',
  'bandit-venue-admin',
  'bandit-developer',
])

const MACHINE_SIGN_IN = new Set(['bandit-operator', 'bandit-technician', 'bandit-venue-admin'])

const PROVIDERS = [
  { id: 'google', label: 'Google' },
  { id: 'x', label: 'X' },
  { id: 'microsoft', label: 'Microsoft' },
  { id: 'steam', label: 'Steam' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'amazon', label: 'Amazon' },
]

const LAST_METHOD_TIP = 'Set a password or link another sign-in method first'
const actionButtonSx = { alignSelf: 'flex-start', width: 'auto', px: 2, textTransform: 'none' }

function publishProfile(profile) {
  if (typeof window === 'undefined' || !profile) return
  window.dispatchEvent(new CustomEvent('bandit:profile-updated', { detail: profile }))
}

function Card({ title, children, testId }) {
  return (
    <Box
      data-testid={testId}
      sx={{
        p: 2,
        borderRadius: 2,
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>{title}</Typography>
      {children}
    </Box>
  )
}

function SquareCropper({ file, onCancel, onUse }) {
  const box = 280
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [natural, setNatural] = useState(null)
  const drag = useRef(null)
  const [src, setSrc] = useState('')

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const scale = natural ? Math.max(box / natural.w, box / natural.h) * zoom : 1
  const drawnW = natural ? natural.w * scale : 0
  const drawnH = natural ? natural.h * scale : 0

  const onPointerDown = (event) => {
    drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event) => {
    if (!drag.current) return
    setOffset({
      x: drag.current.ox + event.clientX - drag.current.x,
      y: drag.current.oy + event.clientY - drag.current.y,
    })
  }

  const save = () => {
    if (!natural || !src) return
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 512
      const grow = 512 / box
      const ctx = canvas.getContext('2d')
      ctx.drawImage(
        image,
        ((box - drawnW) / 2 + offset.x) * grow,
        ((box - drawnH) / 2 + offset.y) * grow,
        drawnW * grow,
        drawnH * grow,
      )
      onUse(canvas.toDataURL('image/png'))
    }
    image.src = src
  }

  return (
    <Dialog open onClose={onCancel} data-testid="avatar-cropper">
      <DialogTitle>Crop photo</DialogTitle>
      <DialogContent>
        <Box
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => { drag.current = null }}
          sx={{
            width: box,
            height: box,
            mx: 'auto',
            overflow: 'hidden',
            borderRadius: 2,
            bgcolor: '#11161d',
            cursor: 'grab',
            position: 'relative',
          }}
        >
          {src ? (
            <Box
              component="img"
              alt=""
              src={src}
              draggable={false}
              onLoad={(event) => setNatural({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
              sx={{
                position: 'absolute',
                left: (box - drawnW) / 2 + offset.x,
                top: (box - drawnH) / 2 + offset.y,
                width: drawnW || box,
                height: drawnH || box,
                maxWidth: 'none',
                pointerEvents: 'none',
              }}
            />
          ) : null}
        </Box>
        <Slider
          min={1}
          max={3}
          step={0.05}
          value={zoom}
          onChange={(_event, value) => setZoom(value)}
          aria-label="Zoom"
          sx={{ mt: 2 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="contained" onClick={save} data-testid="avatar-crop-use">Use photo</Button>
      </DialogActions>
    </Dialog>
  )
}

export default function MyProfilePage({ onBack }) {
  const { user } = useAuth()
  const venue = useVenue()?.venue
  const groups = extractGroupsFromUser(user)
  const machineFromToken = groups.some((group) => MACHINE_SIGN_IN.has(group)) ? 'Active' : 'Not issued'
  const [profile, setProfile] = useState(null)
  const [name, setName] = useState('')
  const [nextEmail, setNextEmail] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [cropFile, setCropFile] = useState(null)

  const applyProfile = (next) => {
    if (!next) return
    setProfile(next)
    setName(next.name || '')
    rememberStaffSession(next.sessionGeneration)
    publishProfile(next)
  }

  useEffect(() => {
    let cancelled = false
    getMyProfile().then((result) => {
      if (cancelled || !result.data?.profile) return
      applyProfile(result.data.profile)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const show = (result, ok) => {
    if (result.error) {
      setError(result.error)
      setMessage('')
      return null
    }
    setError('')
    setMessage(ok)
    if (result.data?.profile) applyProfile(result.data.profile)
    return result.data?.profile || null
  }

  const saveName = async () => {
    show(await patchMyProfile({ name }), 'Name saved.')
  }

  const sendEmailCode = async () => {
    const result = await verifyMyEmail({ email: nextEmail })
    const saved = show(result, result.data?.message || 'Confirmation code sent. The current email stays until you enter it.')
    if (saved || !result.error) setCodeSent(true)
  }

  const confirmEmail = async () => {
    const result = await verifyMyEmail({ email: nextEmail, code: emailCode })
    if (show(result, 'Email updated.')) {
      setCodeSent(false)
      setEmailCode('')
      setNextEmail('')
    }
  }

  const savePassword = async () => {
    const body = hasPassword ? { currentPassword, password } : { password }
    if (show(await changeMyPassword(body), hasPassword ? 'Password updated.' : 'Password set.')) {
      setCurrentPassword('')
      setPassword('')
    }
  }

  const setProvider = async (provider, action) => {
    const label = PROVIDERS.find((item) => item.id === provider)?.label || provider
    show(await changeMyProvider({ provider, action }), action === 'link' ? `${label} linked.` : `${label} unlinked.`)
  }

  const useCrop = async (image) => {
    setCropFile(null)
    show(await setMyAvatar(image), 'Photo saved.')
  }

  const choosePhoto = (file) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Use a JPEG, PNG, or WebP image of 5 MB or less.')
      setMessage('')
      return
    }
    setCropFile(file)
  }

  const removePhoto = async () => {
    show(await clearMyAvatar(), 'Photo removed.')
  }

  const signOutOthers = async () => {
    beginStaffSessionAdopt()
    try {
      const result = await signOutMyOtherSessions()
      if (result.error) {
        setError(result.error)
        return
      }
      setError('')
      if (result.data?.profile) applyProfile(result.data.profile)
      setToast('Other console sessions were signed out. This session stays signed in.')
    } finally {
      endStaffSessionAdopt()
    }
  }

  const linked = new Set(profile?.linkedMethods || [])
  const hasPassword = profile?.hasPassword === true || linked.has('email')
  const soleMethod = !hasPassword && linked.size <= 1
  const machineSignIn = profile?.machineSignIn || machineFromToken
  const photo = profile?.avatarThumbnailUrl || profile?.avatarStandardUrl || ''
  const canRemove = profile?.avatarSource === 'custom' || profile?.avatarSource === 'social'
  const nameDirty = name.trim() !== String(profile?.name || '').trim()
  const canOpenStaff = groups.some((group) => STAFF_ADMIN.has(group))
  const emailLabel = profile?.email || user?.email || ''

  const roleChips = groups.map((group) => {
    const label = ROLE_LABEL[group] || group
    const scoped = VENUE_SCOPED.has(group) && venue?.name ? `${label} · ${venue.name}` : label
    return { group, label: scoped }
  })

  return (
    <PageScaffold title="My Profile" onBack={onBack} backLabel="Back">
      <Box data-testid="my-profile" sx={{ maxWidth: 960, mx: 'auto', width: '100%' }}>
        {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
        {message ? <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert> : null}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 3fr) minmax(16rem, 2fr)' },
            gap: 2,
            alignItems: 'start',
          }}
        >
          <Stack spacing={2}>
            <Card title="Profile" testId="my-profile-identity">
              <Stack direction="row" spacing={2} alignItems="center">
                <ProfileAvatar src={photo} name={name || profile?.name} username={profile?.username || user?.username} size={80} testId="my-profile-avatar" />
                <Stack spacing={1} alignItems="flex-start">
                  <Button variant="outlined" component="label" sx={actionButtonSx} data-testid="my-profile-upload">
                    {photo ? 'Change photo' : 'Upload photo'}
                    <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => choosePhoto(event.target.files?.[0])} />
                  </Button>
                  <Button variant="text" color="inherit" disabled={!canRemove} onClick={removePhoto} sx={actionButtonSx} data-testid="my-profile-remove-photo">
                    Remove photo
                  </Button>
                </Stack>
              </Stack>
              <TextField
                label="Username"
                size="small"
                fullWidth
                value={profile?.username || user?.username || ''}
                InputProps={{ readOnly: true }}
                helperText="Your sign-in name. It is not changed here."
                sx={{ mt: 2 }}
                inputProps={{ 'data-testid': 'my-profile-username' }}
              />
              <TextField
                label="Display name"
                size="small"
                fullWidth
                value={name}
                onChange={(event) => setName(event.target.value)}
                sx={{ mt: 2 }}
                inputProps={{ 'data-testid': 'my-profile-name' }}
              />
              <Button variant="contained" onClick={saveName} disabled={!nameDirty} sx={{ ...actionButtonSx, mt: 1.5 }} data-testid="my-profile-save-name">
                Save name
              </Button>
            </Card>

            <Card title="Email" testId="my-profile-email-card">
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                <Typography data-testid="my-profile-email">
                  {emailLabel || 'Not set on this sign-in'}
                </Typography>
                {emailLabel ? <Chip size="small" color="success" label="Verified" /> : null}
              </Stack>
              <TextField
                label="New email"
                type="email"
                size="small"
                fullWidth
                name="email"
                autoComplete="email"
                value={nextEmail}
                onChange={(event) => setNextEmail(event.target.value)}
              />
              <Button variant="contained" onClick={sendEmailCode} sx={{ ...actionButtonSx, mt: 1.5 }} data-testid="my-profile-send-code">
                Send code
              </Button>
              {codeSent ? (
                <Stack spacing={1.5} sx={{ mt: 2 }}>
                  <TextField
                    label="Code"
                    size="small"
                    fullWidth
                    name="email_verification_otp"
                    autoComplete="one-time-code"
                    value={emailCode}
                    onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputProps={{ 'data-testid': 'my-profile-email-code', inputMode: 'numeric', autoComplete: 'one-time-code' }}
                  />
                  <Button variant="contained" onClick={confirmEmail} sx={actionButtonSx} data-testid="my-profile-confirm-email">
                    Confirm email
                  </Button>
                </Stack>
              ) : null}
            </Card>

            <Card title={hasPassword ? 'Change password' : 'Set password'} testId="my-profile-password">
              {hasPassword ? (
                <TextField
                  label="Current password"
                  type="password"
                  size="small"
                  fullWidth
                  name="current-password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  sx={{ mb: 1.5 }}
                />
              ) : null}
              <TextField
                label="New password"
                type="password"
                size="small"
                fullWidth
                name="new-password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <Button variant="contained" onClick={savePassword} sx={{ ...actionButtonSx, mt: 1.5 }} data-testid="my-profile-save-password">
                {hasPassword ? 'Update password' : 'Set password'}
              </Button>
            </Card>
          </Stack>

          <Stack spacing={2}>
            <Card title="Linked sign-in" testId="my-profile-providers">
              <Stack spacing={1}>
                {PROVIDERS.map((provider) => {
                  const connected = linked.has(provider.id)
                  const blocked = connected && soleMethod
                  const control = (
                    <Button
                      size="small"
                      variant={connected ? 'contained' : 'outlined'}
                      disabled={blocked}
                      onClick={() => setProvider(provider.id, connected ? 'unlink' : 'link')}
                      sx={{ ...actionButtonSx, minWidth: 0 }}
                      data-testid={`my-profile-provider-${provider.id}`}
                    >
                      {connected ? 'Connected · Unlink' : 'Link'}
                    </Button>
                  )
                  return (
                    <Stack key={provider.id} direction="row" spacing={1} alignItems="center" justifyContent="space-between">
                      <Stack direction="row" spacing={1} alignItems="center">
                        <ProfileAvatar name={provider.label} username={provider.label} size={28} testId={`provider-mark-${provider.id}`} />
                        <Typography>{provider.label}</Typography>
                      </Stack>
                      {blocked ? <Tooltip title={LAST_METHOD_TIP}><span>{control}</span></Tooltip> : control}
                    </Stack>
                  )
                })}
              </Stack>
            </Card>

            <Card title="Active sessions" testId="my-profile-sessions">
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                This browser stays signed in. Signing out other console sessions does not change machine sign-in.
              </Typography>
              <Button variant="outlined" color="warning" onClick={signOutOthers} sx={actionButtonSx} data-testid="my-profile-sign-out-others">
                Sign out other console sessions
              </Button>
            </Card>

            <Card title="Roles" testId="my-profile-roles-card">
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" data-testid="my-profile-roles">
                {roleChips.length ? roleChips.map((role) => (
                  <Chip key={role.group} size="small" label={role.label} />
                )) : (
                  <Typography color="text.secondary">No role on this sign-in.</Typography>
                )}
              </Stack>
              {canOpenStaff ? (
                <Link
                  component="button"
                  type="button"
                  underline="hover"
                  onClick={() => window.dispatchEvent(new CustomEvent('bandit:open-menu', { detail: 'staff' }))}
                  sx={{ mt: 1.5, display: 'inline-flex' }}
                  data-testid="my-profile-staff-link"
                >
                  View Staff & roles
                </Link>
              ) : (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                  Roles are changed on Staff & roles, not here.
                </Typography>
              )}
            </Card>

            <Card title="Machine sign-in" testId="my-profile-machine-card">
              <Stack direction="row" spacing={1} alignItems="center" data-testid="my-profile-machine">
                <Chip
                  size="small"
                  label={machineSignIn}
                  color={machineSignIn === 'Active' ? 'success' : (machineSignIn === 'Suspended' ? 'warning' : 'default')}
                  variant={machineSignIn === 'Not issued' ? 'outlined' : 'filled'}
                />
                {machineSignIn === 'Active' ? (
                  <Typography variant="body2">{profile?.username || user?.username}</Typography>
                ) : null}
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                Signing out web sessions does not change machine sign-in.
              </Typography>
            </Card>
          </Stack>
        </Box>
      </Box>
      {cropFile ? <SquareCropper file={cropFile} onCancel={() => setCropFile(null)} onUse={useCrop} /> : null}
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4000}
        onClose={() => setToast('')}
        message={toast}
      />
    </PageScaffold>
  )
}
