/**
 * Shared responsive layout tokens for the staff console (FR-SW-UI-019).
 * Below the md breakpoint the console menu is a hamburger drawer.
 * From md up, a permanent rail leaves the page the remaining width.
 */

export const SHELL_HEIGHT = {
  height: '100dvh',
  maxHeight: '100dvh',
  // Older engines without dvh still get a usable shell.
  '@supports not (height: 100dvh)': {
    height: '100vh',
    maxHeight: '100vh',
  },
}

/** Permanent left rail. Hidden below md, where the hamburger drawer is the menu. */
export const NAV_RAIL_SX = {
  display: { xs: 'none', md: 'flex' },
  flexDirection: 'column',
  width: { md: 220, lg: 280 },
  minWidth: { md: 200, lg: 260 },
  maxWidth: { md: 220, lg: 280 },
  flexShrink: 0,
}

export const MAIN_STAGE_SX = {
  flexGrow: 1,
  minWidth: 0,
  minHeight: 0,
  overflow: 'hidden',
  width: '100%',
}

/** Dialog paper that fills short viewports and scales on tablet/desktop. */
export function mediaDialogPaperSx(surface = '#1a1d21') {
  return {
    bgcolor: surface,
    backgroundImage: 'none',
    color: '#fff',
    width: '100%',
    margin: { xs: 0, sm: 2 },
    maxWidth: { xs: '100%', sm: 560, md: 640 },
    height: { xs: '100%', sm: 'auto' },
    maxHeight: { xs: '100dvh', sm: '92dvh' },
    display: 'flex',
    flexDirection: 'column',
    '@supports not (height: 100dvh)': {
      maxHeight: { xs: '100vh', sm: '92vh' },
    },
  }
}

export const mediaDialogContentSx = {
  p: 0,
  display: 'flex',
  flexDirection: 'column',
  flex: '1 1 auto',
  minHeight: 0,
  height: { xs: '100%', sm: 'min(720px, 92dvh)' },
  maxHeight: { xs: '100%', sm: '92dvh' },
  overflow: 'hidden',
  '@supports not (height: 100dvh)': {
    height: { xs: '100%', sm: 'min(720px, 92vh)' },
    maxHeight: { xs: '100%', sm: '92vh' },
  },
}
