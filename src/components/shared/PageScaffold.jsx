import React from 'react'
import { Alert, Box, Paper, Typography } from '@mui/material'
import { useVenue } from '../../session/VenueContext'

/**
 * One form section. The venue is a short blue line, then the page title in white.
 * @param {'default' | 'immersive'} [tone]
 * immersive — transparent shell for stylized fleet/analytics surfaces
 */
function venueLine(venueCtx) {
  if (!venueCtx) return null
  if (venueCtx.empty) {
    return (
      <Alert severity="warning" data-testid="venue-banner" sx={{ mb: 1 }}>
        Ask the Account Owner to assign this login to a venue.
      </Alert>
    )
  }
  if (!venueCtx.venue) return null
  const name = venueCtx.venue.name || venueCtx.venue.venueId
  return (
    <Typography
      data-testid="venue-banner"
      variant="body2"
      sx={{ color: 'primary.main', fontWeight: 600, mb: 0.25, lineHeight: 1.3 }}
    >
      {`Venue : ${name}`}
    </Typography>
  )
}

export default function PageScaffold({ title, description, children, tone = 'default' }) {
  const immersive = tone === 'immersive'
  const venueCtx = useVenue()
  return (
    <Box sx={{ pt: 0.5, pl: 0.5, pr: 1.5, pb: 1.5, height: '100%', overflowY: 'auto' }} tabIndex={0}>
      <Paper
        elevation={immersive ? 0 : 1}
        sx={{
          pt: 1.5,
          px: 2,
          pb: 2,
          bgcolor: immersive ? 'transparent' : undefined,
          backgroundImage: immersive ? 'none' : undefined,
          boxShadow: immersive ? 'none' : undefined,
          color: immersive ? '#e8eee9' : undefined,
        }}
      >
        {venueLine(venueCtx)}
        <Typography
          component="h2"
          variant="h4"
          sx={{ fontWeight: 600, color: '#fff', lineHeight: 1.15, mb: description ? 0.5 : (children ? 1.5 : 0) }}
        >
          {title}
        </Typography>
        {description ? (
          <Typography
            variant="body1"
            sx={{
              mb: children ? 2 : 0,
              color: immersive ? 'rgba(255,255,255,0.72)' : 'text.secondary',
            }}
          >
            {description}
          </Typography>
        ) : null}
        {children}
      </Paper>
    </Box>
  )
}
