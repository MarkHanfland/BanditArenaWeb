import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'

const MediaSelectionContext = createContext(null)

/**
 * App-level media selection navigation (browse → detail screens).
 * Callers open the flow; AppDashboard shows the screens in the main stage.
 */
export function MediaSelectionProvider({ children }) {
  const [session, setSession] = useState(null)

  const openMediaSelection = useCallback((options = {}) => {
    // Blur before the stage swaps so MUI/ARIA does not hide #root while a button keeps focus.
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    setSession({
      media: Array.isArray(options.media) ? options.media : [],
      selectedMediaId: options.selectedMediaId || '',
      venueName: options.venueName || '',
      policyProfile: options.policyProfile || 'booking',
      testIdPrefix: options.testIdPrefix || 'media-select',
      onSelect: typeof options.onSelect === 'function' ? options.onSelect : null,
      onCancel: typeof options.onCancel === 'function' ? options.onCancel : null,
      view: 'browse',
      detailMediaId: null,
    })
  }, [])

  const closeMediaSelection = useCallback(() => {
    setSession((current) => {
      current?.onCancel?.()
      return null
    })
  }, [])

  const completeMediaSelection = useCallback((item) => {
    setSession((current) => {
      current?.onSelect?.(item)
      return null
    })
  }, [])

  const showBrowse = useCallback(() => {
    setSession((current) => (current ? { ...current, view: 'browse', detailMediaId: null } : current))
  }, [])

  const showDetail = useCallback((mediaId) => {
    setSession((current) => (
      current
        ? { ...current, view: 'detail', detailMediaId: mediaId || null }
        : current
    ))
  }, [])

  const value = useMemo(() => ({
    active: Boolean(session),
    session,
    openMediaSelection,
    closeMediaSelection,
    completeMediaSelection,
    showBrowse,
    showDetail,
  }), [session, openMediaSelection, closeMediaSelection, completeMediaSelection, showBrowse, showDetail])

  return (
    <MediaSelectionContext.Provider value={value}>
      {children}
    </MediaSelectionContext.Provider>
  )
}

export function useMediaSelection() {
  const ctx = useContext(MediaSelectionContext)
  if (!ctx) {
    throw new Error('useMediaSelection must be used within MediaSelectionProvider')
  }
  return ctx
}
