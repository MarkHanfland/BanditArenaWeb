import React from 'react'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useConsoleChrome } from '../../session/ConsoleChrome'
import { useVenue } from '../../session/VenueContext'

/**
 * One form section. The page title is white. Customer and venue stay in the top bar.
 * @param {'default' | 'immersive'} [tone]
 * immersive — transparent shell for stylized fleet/analytics surfaces
 */

function venueLine(venueCtx, canAddVenue) {
  if (!venueCtx) return null
  if (venueCtx.venueError && !venueCtx.venue) {
    return (
      <Alert
        severity="error"
        data-testid="venue-banner"
        sx={{ mb: 1 }}
        action={<Button color="inherit" size="small" onClick={() => venueCtx.refresh()}>Try again</Button>}
      >
        The venue list could not be loaded.
      </Alert>
    )
  }
  if (venueCtx.empty) {
    return (
      <Alert severity="warning" data-testid="venue-banner" sx={{ mb: 1 }}>
        {canAddVenue
          ? 'This customer has no open venue. Add or reactivate one in Customers & Venues.'
          : 'Ask the Account Owner to assign this login to a venue.'}
      </Alert>
    )
  }
  if (!venueCtx.venue) return null
  const name = venueCtx.venue.name || venueCtx.venue.venueId
  const home = venueCtx.venue.policyProfile === 'home' || venueCtx.venue.siteKind === 'home'
  return (
    <Typography
      data-testid="venue-banner"
      variant="body2"
      sx={{ color: 'primary.main', fontWeight: 600, mb: 0.25, lineHeight: 1.3 }}
    >
      {home ? `Household : ${name}` : `Venue : ${name}`}
    </Typography>
  )
}

/**
 * @param {boolean} [fill] When true, the page fills the main stage height (dashboard composition).
 */
export default function PageScaffold({ title, description, eyebrow = null, actions = null, status = null, children, tone = 'default', fill = false, titleOnly = false, onBack = null, backLabel = '', backTestId = 'machine-detail-back' }) {
  const immersive = tone === 'immersive'
  const venueCtx = useVenue()
  const chrome = useConsoleChrome()
  const scopeLine = chrome.adminCenter ? null : venueLine(venueCtx, Boolean(venueCtx?.canManageCustomers))
  return (
    <Box
      sx={{
        pt: titleOnly && fill ? 0.25 : { xs: 0.75, md: 1 },
        pl: titleOnly && fill ? 0.5 : { xs: 1, md: 1.5 },
        pr: titleOnly && fill ? 0.5 : { xs: 1, md: 1.5 },
        pb: titleOnly && fill ? 0.25 : { xs: 1, md: 1.5 },
        height: '100%',
        minHeight: 0,
        minWidth: 0,
        width: '100%',
        overflowY: fill ? 'hidden' : 'auto',
        overflowX: 'hidden',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
      }}
      tabIndex={0}
    >
      <Box
        sx={{
          pt: titleOnly && fill ? 0.5 : { xs: 1, md: 1.25 },
          px: titleOnly && fill ? 0.75 : { xs: 1.25, md: 2 },
          pb: titleOnly && fill ? 0.25 : { xs: 1.25, md: 1.5 },
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          flex: fill ? '1 1 auto' : '0 1 auto',
          minHeight: fill ? 0 : undefined,
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
          bgcolor: immersive ? 'transparent' : 'background.paper',
          color: immersive ? '#e8eee9' : undefined,
          borderRadius: immersive ? 0 : 1,
        }}
      >
        {titleOnly ? null : scopeLine}
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1}
          alignItems={{ xs: 'flex-start', md: 'flex-start' }}
          justifyContent="space-between"
          sx={{ mb: children ? 1 : 0, minWidth: 0, flexShrink: 0 }}
        >
          <Box sx={{ minWidth: 0, flex: '1 1 auto' }}>
            {!titleOnly && eyebrow ? (
              <Typography
                variant="body2"
                sx={{
                  color: immersive ? 'rgba(255,255,255,0.62)' : 'text.secondary',
                  fontWeight: 500,
                  mb: 0.35,
                  fontSize: '0.95rem',
                }}
              >
                {eyebrow}
              </Typography>
            ) : null}
            <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0, flexWrap: 'wrap' }}>
              {onBack && titleOnly ? (
                <Button
                  startIcon={<ArrowBackIcon />}
                  onClick={onBack}
                  sx={{ minHeight: 36, flexShrink: 0, color: '#fff' }}
                  data-testid={backTestId}
                >
                  {backLabel}
                </Button>
              ) : null}
              <Typography
                component="h2"
                variant="h4"
                sx={{
                  fontWeight: 600,
                  color: '#fff',
                  lineHeight: 1.15,
                  mb: !titleOnly && description ? 0.35 : 0,
                  fontSize: titleOnly ? '1.35rem' : 'clamp(1.5rem, 1.15rem + 1.4vw, 2.25rem)',
                  overflowWrap: 'anywhere',
                }}
              >
                {title}
              </Typography>
              {status}
            </Stack>
            {onBack && !titleOnly ? (
              <Button
                startIcon={<ArrowBackIcon />}
                onClick={onBack}
                sx={{ minHeight: 36, flexShrink: 0, color: '#fff', mt: 0.5 }}
                data-testid={backTestId}
              >
                {backLabel}
              </Button>
            ) : null}
            {!titleOnly && description ? (
              <Typography
                variant="body1"
                sx={{
                  color: immersive ? 'rgba(255,255,255,0.72)' : 'text.secondary',
                  fontSize: 'clamp(0.95rem, 0.88rem + 0.3vw, 1.1rem)',
                }}
              >
                {description}
              </Typography>
            ) : null}
          </Box>
          {actions ? (
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ flexShrink: 0, maxWidth: '100%' }}>
              {actions}
            </Stack>
          ) : null}
        </Stack>
        <Box
          sx={{
            minWidth: 0,
            width: '100%',
            flex: fill ? '1 1 auto' : undefined,
            minHeight: fill ? 0 : undefined,
            display: fill ? 'flex' : 'block',
            flexDirection: fill ? 'column' : undefined,
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  )
}
