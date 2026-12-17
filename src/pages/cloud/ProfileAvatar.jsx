import React from 'react'
import { Box } from '@mui/material'

export function profileInitials(name, username) {
  const source = String(name || username || '').trim()
  const parts = source.split(/[\s._@-]+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  const compact = source.replace(/[^A-Za-z0-9]/g, '')
  return (compact.slice(0, 2) || '??').toUpperCase()
}

export default function ProfileAvatar({ src, name, username, size = 32, testId = 'profile-avatar' }) {
  const initials = profileInitials(name, username)
  return (
    <Box
      data-testid={testId}
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        borderRadius: '50%',
        overflow: 'hidden',
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: '#263042',
        color: '#f4f7fb',
        fontSize: Math.max(11, Math.round(size * 0.34)),
        fontWeight: 700,
        letterSpacing: '0.02em',
      }}
    >
      {src ? (
        <Box component="img" alt="" src={src} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : initials}
    </Box>
  )
}
