import React, { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { putMediaVenues } from '../../api/cloud'
import { useConsoleChrome } from '../../session/ConsoleChrome'

const PROFILE_LABEL = {
  booking: 'Booking',
  theme_park: 'Theme Park',
  training: 'Training',
  home: 'Home',
}

const PROFILE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'booking', label: 'Booking' },
  { id: 'theme_park', label: 'Theme Park' },
  { id: 'training', label: 'Training' },
]

function profileLabel(profile) {
  return PROFILE_LABEL[profile] || profile || PROFILE_LABEL.booking
}

function venuePlace(venue) {
  const city = venue.city || ''
  const region = venue.state || venue.region || ''
  const place = [city, region].filter(Boolean).join(', ') || venue.formattedAddress || ''
  return [place, profileLabel(venue.policyProfile || 'booking')].filter(Boolean).join(' · ')
}

function supportsProfile(item, venue) {
  const profiles = Array.isArray(item?.supportedProfiles) && item.supportedProfiles.length
    ? item.supportedProfiles
    : ['booking', 'theme_park', 'training', 'home']
  return profiles.includes(venue.policyProfile || 'booking')
}

function isLockedRide(venue, mediaId) {
  return venue?.policyProfile === 'theme_park' && venue.lockedMediaId === mediaId
}

function matchesQuery(venue, query) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const hay = [
    venue.name,
    venue.city,
    venue.state,
    venue.region,
    venue.formattedAddress,
    venue.policyProfile,
    profileLabel(venue.policyProfile),
  ].filter(Boolean).join(' ').toLowerCase()
  return hay.includes(q)
}

function rowStatus(venueId, access, mediaId, stagedIds) {
  if (!stagedIds.has(venueId)) return null
  const existing = access?.[venueId]?.[mediaId]
  if (existing && existing.permitted && existing.enabled === false) return 'Permitted · Hidden'
  return 'Enabled on Menu'
}

export function venueCountLabel(permitted, total) {
  if (!total) return 'No venues'
  if (permitted === total) return `All ${total} venue${total === 1 ? '' : 's'}`
  return `${permitted} of ${total} venues permitted`
}

export default function ManageVenuesDialog({
  item,
  venues,
  access,
  orgId,
  open,
  onClose,
  onSaved,
}) {
  const [permitted, setPermitted] = useState([])
  const [leftSelected, setLeftSelected] = useState([])
  const [rightSelected, setRightSelected] = useState([])
  const [leftAnchor, setLeftAnchor] = useState(-1)
  const [rightAnchor, setRightAnchor] = useState(-1)
  const [leftQuery, setLeftQuery] = useState('')
  const [rightQuery, setRightQuery] = useState('')
  const [profileFilter, setProfileFilter] = useState('all')
  const [warning, setWarning] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !item) return
    const ids = (venues || [])
      .filter((venue) => access?.[venue.venueId]?.[item.mediaId]?.permitted)
      .map((venue) => venue.venueId)
    setPermitted(ids)
    setLeftSelected([])
    setRightSelected([])
    setLeftAnchor(-1)
    setRightAnchor(-1)
    setLeftQuery('')
    setRightQuery('')
    setProfileFilter('all')
    setWarning('')
    setError('')
  }, [open, item, venues, access])

  const permittedSet = useMemo(() => new Set(permitted), [permitted])

  const available = useMemo(
    () => (venues || []).filter((venue) => !permittedSet.has(venue.venueId)),
    [venues, permittedSet],
  )
  const permittedVenues = useMemo(
    () => (venues || []).filter((venue) => permittedSet.has(venue.venueId)),
    [venues, permittedSet],
  )

  const filteredAvailable = useMemo(() => available.filter((venue) => {
    if (profileFilter !== 'all' && (venue.policyProfile || 'booking') !== profileFilter) return false
    return matchesQuery(venue, leftQuery)
  }), [available, leftQuery, profileFilter])

  const filteredPermitted = useMemo(
    () => permittedVenues.filter((venue) => matchesQuery(venue, rightQuery)),
    [permittedVenues, rightQuery],
  )

  const movableAvailable = filteredAvailable.filter((venue) => item && supportsProfile(item, venue))
  const chrome = useConsoleChrome()

  const toggle = (list, setList, id, index, anchor, setAnchor, shiftKey) => {
    if (shiftKey && anchor >= 0) {
      const start = Math.min(anchor, index)
      const end = Math.max(anchor, index)
      const range = list.slice(start, end + 1).map((venue) => venue.venueId)
      setList((current) => [...new Set([...current, ...range])])
      return
    }
    setAnchor(index)
    setList((current) => (
      current.includes(id) ? current.filter((row) => row !== id) : [...current, id]
    ))
  }

  const moveToPermitted = (ids) => {
    const allowed = ids.filter((id) => {
      const venue = (venues || []).find((row) => row.venueId === id)
      return venue && item && supportsProfile(item, venue) && !permittedSet.has(id)
    })
    if (!allowed.length) return
    setPermitted((current) => [...current, ...allowed])
    setLeftSelected((current) => current.filter((id) => !allowed.includes(id)))
    setWarning('')
  }

  const moveToAvailable = (ids) => {
    const locked = ids
      .map((id) => (venues || []).find((row) => row.venueId === id))
      .filter((venue) => venue && isLockedRide(venue, item?.mediaId))
    const lockedIds = new Set(locked.map((venue) => venue.venueId))
    const moving = ids.filter((id) => permittedSet.has(id) && !lockedIds.has(id))
    if (locked.length) {
      const names = locked.map((venue) => venue.name || venue.venueId).join(', ')
      setWarning(`Cannot remove ${names} — this title is currently locked as its active ride.`)
    } else {
      setWarning('')
    }
    if (!moving.length) return
    setPermitted((current) => current.filter((id) => !moving.includes(id)))
    setRightSelected((current) => current.filter((id) => !moving.includes(id)))
  }

  const save = async () => {
    if (!item || !orgId) {
      setError('The customer is not loaded yet.')
      return
    }
    setSaving(true)
    setError('')
    const result = await putMediaVenues(orgId, item.mediaId, permitted)
    setSaving(false)
    if (result.error) {
      setError(result.error)
      if (result.code === 'TITLE_LOCKED_FOR_THEME_PARK' || /locked as its active ride/i.test(result.error)) {
        setWarning(result.error)
      }
      return
    }
    onSaved?.(item.mediaId, permitted)
    onClose?.()
  }

  if (!item) return null

  const proprietary = Boolean(item.proprietary || item.ownerOrgId || item.visibility === 'private' || item.locallyRegistered)
  const licenseLabel = proprietary
    ? 'Proprietary'
    : (item.entitled === false ? 'Available to License' : 'Licensed')
  const profiles = Array.isArray(item.supportedProfiles) && item.supportedProfiles.length
    ? item.supportedProfiles
    : ['booking', 'theme_park', 'training', 'home']
  const image = item.image || item.cover || ''
  const customerLabel = chrome.operator?.name ? `Customer: ${chrome.operator.name}` : ''
  const leftVisible = movableAvailable
  const leftAllChecked = leftVisible.length > 0 && leftVisible.every((venue) => leftSelected.includes(venue.venueId))

  const renderRow = (venue, { side, index, selected, onToggle }) => {
    const unsupported = side === 'left' && !supportsProfile(item, venue)
    const checked = selected.includes(venue.venueId)
    const status = side === 'right' ? rowStatus(venue.venueId, access, item.mediaId, permittedSet) : null
    const body = (
      <Box
        component="div"
        role="option"
        aria-selected={checked}
        data-testid={`venue-row-${side}-${venue.venueId}`}
        onClick={(event) => {
          if (unsupported) return
          onToggle(venue.venueId, index, event.shiftKey)
        }}
        onDoubleClick={() => {
          if (unsupported) return
          if (side === 'left') moveToPermitted([venue.venueId])
          else moveToAvailable([venue.venueId])
        }}
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 1,
          px: 1,
          py: 0.75,
          cursor: unsupported ? 'not-allowed' : 'pointer',
          opacity: unsupported ? 0.45 : 1,
          bgcolor: checked ? 'action.selected' : 'transparent',
          '&:hover': { bgcolor: unsupported ? 'transparent' : 'action.hover' },
        }}
      >
        <Checkbox
          size="small"
          checked={checked}
          disabled={unsupported}
          tabIndex={-1}
          sx={{ p: 0.25, mt: 0.25 }}
        />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
            <Typography variant="body2" noWrap sx={{ fontWeight: 600, minWidth: 0 }}>
              {venue.name || venue.venueId}
            </Typography>
            {status ? (
              <Chip size="small" variant="outlined" label={status} sx={{ flexShrink: 0, maxWidth: 160 }} />
            ) : null}
          </Stack>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
            {venuePlace(venue)}
          </Typography>
        </Box>
      </Box>
    )
    if (!unsupported) return <Box key={venue.venueId}>{body}</Box>
    return (
      <Tooltip key={venue.venueId} title={`Title does not support ${profileLabel(venue.policyProfile)} profile`}>
        {body}
      </Tooltip>
    )
  }

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth={false}
      scroll="paper"
      data-testid="manage-venues-dialog"
      sx={{
        '& .MuiDialog-paper': {
          width: 'min(960px, calc(100vw - 48px))',
          maxWidth: 960,
        },
      }}
      PaperProps={{ sx: { width: 'min(960px, calc(100vw - 48px))', maxWidth: 960, bgcolor: '#161B22' } }}
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Box
            sx={{
              width: 120,
              aspectRatio: '16 / 9',
              borderRadius: 1,
              overflow: 'hidden',
              flexShrink: 0,
              bgcolor: 'action.hover',
              backgroundImage: image ? `url(${image})` : 'none',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>{`Manage Venues — ${item.name}`}</Typography>
            {customerLabel ? (
              <Typography variant="body2" color="text.secondary" data-testid="manage-venues-customer" sx={{ mt: 0.25 }}>
                {customerLabel}
              </Typography>
            ) : null}
            <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" sx={{ mt: 0.75 }}>
              <Chip
                size="small"
                label={licenseLabel}
                color={proprietary ? 'secondary' : (item.entitled === false ? 'default' : 'success')}
                variant={item.entitled === false && !proprietary ? 'outlined' : 'filled'}
                data-testid="manage-venues-license"
              />
              {profiles.map((profile) => (
                <Chip key={profile} size="small" variant="outlined" label={profileLabel(profile)} />
              ))}
            </Stack>
          </Box>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        {warning ? <Alert severity="warning" sx={{ mb: 1.5 }} data-testid="venue-lock-warning">{warning}</Alert> : null}
        {error ? <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert> : null}
        {!item.proprietary && item.entitled === false ? (
          <Alert severity="info" sx={{ mb: 1.5 }}>
            This customer is not licensed for this title yet. Venues cannot be added until it is licensed.
          </Alert>
        ) : null}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 176px minmax(0, 1fr)' },
            gap: 1.5,
            alignItems: 'stretch',
          }}
        >
          <VenuePane
            title={`Available Venues (${filteredAvailable.length})`}
            query={leftQuery}
            onQuery={setLeftQuery}
            queryLabel="Filter available venues..."
            queryTestId="venue-available-search"
            profileFilter={profileFilter}
            onProfile={setProfileFilter}
            selectAll={leftAllChecked}
            onSelectAll={(checked) => {
              setLeftSelected(checked ? leftVisible.map((venue) => venue.venueId) : [])
            }}
            selectAllTestId="venue-select-all-available"
          >
            {filteredAvailable.map((venue, index) => renderRow(venue, {
              side: 'left',
              index,
              selected: leftSelected,
              onToggle: (id, _rowIndex, shiftKey) => {
                const movable = filteredAvailable.filter((row) => supportsProfile(item, row))
                toggle(
                  movable,
                  setLeftSelected,
                  id,
                  movable.findIndex((row) => row.venueId === id),
                  leftAnchor,
                  setLeftAnchor,
                  shiftKey,
                )
              },
            }))}
          </VenuePane>
          <Stack spacing={1} justifyContent="center" sx={{ py: { md: 6 } }}>
            <MoveButton
              disabled={!leftSelected.length || (item.entitled === false && !proprietary)}
              testId="venue-add-selected"
              onClick={() => moveToPermitted(leftSelected)}
              label="Add Selected >"
            />
            <MoveButton
              disabled={!movableAvailable.length || (item.entitled === false && !proprietary)}
              testId="venue-add-filtered"
              onClick={() => moveToPermitted(movableAvailable.map((venue) => venue.venueId))}
              label="Add All Filtered >>"
            />
            <MoveButton
              disabled={!rightSelected.length}
              testId="venue-remove-selected"
              onClick={() => moveToAvailable(rightSelected)}
              label="< Remove Selected"
            />
            <MoveButton
              disabled={!filteredPermitted.length}
              testId="venue-remove-filtered"
              onClick={() => moveToAvailable(filteredPermitted.map((venue) => venue.venueId))}
              label="<< Remove All Filtered"
            />
          </Stack>
          <VenuePane
            title={`Permitted Venues (${filteredPermitted.length})`}
            query={rightQuery}
            onQuery={setRightQuery}
            queryLabel="Filter permitted venues..."
            queryTestId="venue-permitted-search"
            selectAll={filteredPermitted.length > 0 && filteredPermitted.every((venue) => rightSelected.includes(venue.venueId))}
            onSelectAll={(checked) => {
              setRightSelected(checked ? filteredPermitted.map((venue) => venue.venueId) : [])
            }}
            selectAllTestId="venue-select-all-visible"
          >
            {filteredPermitted.map((venue, index) => renderRow(venue, {
              side: 'right',
              index,
              selected: rightSelected,
              onToggle: (id, rowIndex, shiftKey) => toggle(
                filteredPermitted,
                setRightSelected,
                id,
                rowIndex,
                rightAnchor,
                setRightAnchor,
                shiftKey,
              ),
            }))}
          </VenuePane>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, bgcolor: '#161B22', borderTop: '1px solid #263042' }}>
        <Button onClick={onClose} disabled={saving} data-testid="venue-cancel">Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving || !orgId} data-testid="venue-save">
          {saving ? 'Saving…' : 'Save Venue Access'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

const moveButtonSx = {
  whiteSpace: 'nowrap',
  minHeight: 36,
  px: 1.25,
  borderColor: 'rgba(255,255,255,0.5)',
  color: '#fff',
  '&.Mui-disabled': {
    opacity: 0.4,
    cursor: 'not-allowed',
    pointerEvents: 'auto',
    borderColor: 'rgba(255,255,255,0.35)',
    color: 'rgba(255,255,255,0.72)',
  },
}

function MoveButton({ disabled, testId, onClick, label }) {
  return (
    <Button
      variant="outlined"
      disabled={disabled}
      data-testid={testId}
      onClick={onClick}
      sx={moveButtonSx}
    >
      {label}
    </Button>
  )
}

function VenuePane({
  title,
  query,
  onQuery,
  queryLabel,
  queryTestId,
  profileFilter,
  onProfile,
  selectAll,
  onSelectAll,
  selectAllTestId = 'venue-select-all-visible',
  children,
}) {
  return (
    <Stack spacing={1} sx={{ minWidth: 0 }}>
      <Typography variant="subtitle2">{title}</Typography>
      <TextField
        size="small"
        value={query}
        placeholder={queryLabel}
        onChange={(event) => onQuery(event.target.value)}
        inputProps={{ 'data-testid': queryTestId }}
      />
      {onProfile ? (
        <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
          {PROFILE_FILTERS.map((filter) => (
            <Chip
              key={filter.id}
              size="small"
              label={filter.label}
              color={profileFilter === filter.id ? 'primary' : 'default'}
              variant={profileFilter === filter.id ? 'filled' : 'outlined'}
              onClick={() => onProfile(filter.id)}
              data-testid={`venue-profile-${filter.id}`}
            />
          ))}
        </Stack>
      ) : null}
      {onSelectAll ? (
        <Stack direction="row" spacing={0.5} alignItems="center">
          <Checkbox
            size="small"
            checked={Boolean(selectAll)}
            onChange={(event) => onSelectAll(event.target.checked)}
            inputProps={{ 'data-testid': selectAllTestId }}
            sx={{ p: 0.25 }}
          />
          <Typography variant="caption" color="text.secondary">Select all visible</Typography>
        </Stack>
      ) : null}
      <Box
        role="listbox"
        sx={{
          height: 420,
          overflow: 'auto',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 1,
        }}
      >
        {children}
      </Box>
    </Stack>
  )
}
