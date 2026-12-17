import React, { useState } from 'react'
import {
  Button,
  CircularProgress,
  Stack,
  TextField,
} from '@mui/material'
import { usePlayerSession } from '../../session/PlayerSessionContext'
import { useVenue } from '../../session/VenueContext'
import { useMediaSelection } from '../../session/MediaSelectionContext'
import { playerDisplayName } from '../../session/playerSelectUtils'
import PlayerSelectDialog from './PlayerSelectDialog'

/** Matches the TREAD direction arrow on the dashboard canvas. */
export const TREAD_GREEN = '#00d4aa'
const STATUS_BLUE = '#00e5ff'

const endSessionButtonSx = {
  color: STATUS_BLUE,
  borderColor: STATUS_BLUE,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  '&:hover': {
    borderColor: STATUS_BLUE,
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
  },
  '&.Mui-disabled': {
    borderColor: 'rgba(0, 229, 255, 0.3)',
    color: 'rgba(0, 229, 255, 0.4)',
  },
}

const startSessionButtonSx = {
  color: TREAD_GREEN,
  borderColor: TREAD_GREEN,
  fontWeight: 700,
  whiteSpace: 'nowrap',
  '&:hover': {
    borderColor: TREAD_GREEN,
    backgroundColor: 'rgba(0, 212, 170, 0.08)',
  },
  '&.Mui-disabled': {
    borderColor: 'rgba(0, 212, 170, 0.3)',
    color: 'rgba(0, 212, 170, 0.4)',
  },
}

const lockedFieldSx = {
  '& .MuiOutlinedInput-root.Mui-disabled': {
    '& fieldset': { borderColor: 'rgba(224, 224, 224, 0.12)' },
    '&:hover fieldset': { borderColor: 'rgba(224, 224, 224, 0.12)' },
  },
  '& .MuiInputBase-input.Mui-disabled': {
    WebkitTextFillColor: 'rgba(224, 224, 224, 0.38)',
    cursor: 'default',
  },
  '& .MuiInputLabel-root.Mui-disabled': {
    color: 'rgba(224, 224, 224, 0.38)',
  },
}

/**
 * @param {'all' | 'player' | 'action'} part
 *   all    — picker + media + Start/End (User tab)
 *   player — picker + media (status bar left)
 *   action — Start/End Session only (status bar right)
 */
export default function PlayerSessionControls({
  compact = false,
  deviceOnline = true,
  part = 'all',
}) {
  const {
    session,
    selected,
    setSelected,
    options,
    mediaOptions,
    selectedMediaId,
    setSelectedMediaId,
    busy,
    sessionActive,
    handleStart,
    handleEnd,
  } = usePlayerSession()
  const venueCtx = useVenue()
  const { openMediaSelection } = useMediaSelection()
  const [pickerOpen, setPickerOpen] = useState(false)

  const selectTestId = compact ? 'header-player-select' : 'player-select'
  const mediaTestId = compact ? 'header-media-select' : 'media-select'
  const dialogTestId = compact ? 'header-player-select-dialog' : 'player-select-dialog'
  const mediaDialogTestId = compact ? 'header-media-select' : 'media-select'
  const showPlayer = part === 'all' || part === 'player'
  const showAction = part === 'all' || part === 'action'

  const playerValue = sessionActive
    ? (session?.displayName || session?.userId || '')
    : (selected ? playerDisplayName(selected) : '')
  const mediaValue = sessionActive
    ? (session?.mediaId || selectedMediaId || '')
    : (selectedMediaId || '')
  const mediaDisplayName = (() => {
    const id = mediaValue
    const match = mediaOptions.find((item) => item.mediaId === id)
    return match?.name || id || ''
  })()

  if (!deviceOnline) {
    return null
  }

  const endButton = (
    <Button
      variant="outlined"
      size="small"
      onClick={handleEnd}
      disabled={busy}
      data-testid={compact ? 'header-session-end' : 'session-end'}
      sx={endSessionButtonSx}
    >
      {busy ? 'Ending...' : 'End Session'}
    </Button>
  )

  const startButton = (
    <Button
      variant="outlined"
      size="small"
      onClick={handleStart}
      disabled={busy || !selected?.userId || !selectedMediaId}
      data-testid={compact ? 'header-session-start' : 'session-start'}
      sx={startSessionButtonSx}
    >
      {busy ? <CircularProgress size={14} color="inherit" /> : 'Start Session'}
    </Button>
  )

  if (part === 'action') {
    return sessionActive ? endButton : startButton
  }

  const compactFieldSx = {
    flexShrink: 0,
    bgcolor: compact ? 'background.default' : undefined,
    borderRadius: 1,
    ...(sessionActive ? lockedFieldSx : {}),
  }

  return (
    <>
      <Stack
        direction={compact ? 'row' : 'column'}
        spacing={1}
        alignItems={compact ? 'center' : 'stretch'}
        sx={{ minWidth: compact ? 'auto' : '100%', flexShrink: 0 }}
      >
        {showPlayer && (
          <TextField
            size="small"
            label={compact ? 'Player' : 'Enrolled Player'}
            value={playerValue}
            placeholder={options.length ? 'Select Player…' : 'No active Players'}
            helperText={
              !compact && !sessionActive && options.length === 0
                ? 'Seed demo accounts or activate under Enrollment / Check-In'
                : undefined
            }
            onClick={() => {
              if (!sessionActive) {
                setPickerOpen(true)
              }
            }}
            disabled={sessionActive}
            InputProps={{
              readOnly: true,
            }}
            inputProps={{
              'data-testid': selectTestId,
              style: { cursor: sessionActive ? 'default' : 'pointer' },
            }}
            sx={{
              minWidth: compact ? { xs: 120, md: 150 } : undefined,
              width: compact ? { xs: 132, md: 165 } : undefined,
              maxWidth: compact ? '100%' : undefined,
              ...compactFieldSx,
              '& .MuiInputBase-root': {
                cursor: sessionActive ? 'default' : 'pointer',
              },
            }}
          />
        )}
        {showPlayer && (
          <TextField
            size="small"
            label={compact ? 'Media' : 'Media title'}
            value={mediaDisplayName}
            placeholder={mediaOptions.length ? 'Select media…' : 'No media'}
            helperText={
              !compact && !sessionActive && mediaOptions.length === 0
                ? 'Create titles under Media, or seed demo media'
                : undefined
            }
            onClick={() => {
              if (sessionActive) return
              openMediaSelection({
                media: mediaOptions,
                selectedMediaId,
                venueName: venueCtx?.venue?.name || '',
                policyProfile: venueCtx?.venue?.policyProfile || 'booking',
                testIdPrefix: mediaDialogTestId,
                onSelect: (item) => setSelectedMediaId(item.mediaId),
              })
            }}
            disabled={sessionActive}
            InputProps={{
              readOnly: true,
            }}
            inputProps={{
              'data-testid': mediaTestId,
              style: { cursor: sessionActive ? 'default' : 'pointer' },
            }}
            sx={{
              minWidth: compact ? { xs: 160, md: 220 } : undefined,
              width: compact ? { xs: 180, md: 260, lg: 300 } : undefined,
              maxWidth: compact ? '100%' : undefined,
              ...compactFieldSx,
              '& .MuiInputBase-root': {
                cursor: sessionActive ? 'default' : 'pointer',
              },
            }}
          />
        )}
        {showAction && (sessionActive ? endButton : startButton)}
      </Stack>

      {showPlayer && (
        <PlayerSelectDialog
          open={pickerOpen && !sessionActive}
          onClose={() => setPickerOpen(false)}
          onSelect={setSelected}
          players={options}
          selected={selected}
          testIdPrefix={dialogTestId}
        />
      )}
    </>
  )
}
