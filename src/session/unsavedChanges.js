/**
 * One page at a time can hold changes that are not saved. The menu and the venue selector ask before they
 * close it, and the browser asks before the tab is closed or reloaded.
 */
let unsaved = false

function askBrowser(event) {
  event.preventDefault()
  event.returnValue = ''
}

export function setUnsavedChanges(value) {
  if (Boolean(value) === unsaved) return
  unsaved = Boolean(value)
  if (typeof window === 'undefined') return
  if (unsaved) window.addEventListener('beforeunload', askBrowser)
  else window.removeEventListener('beforeunload', askBrowser)
}

export function hasUnsavedChanges() {
  return unsaved
}

/** True when the page may close. Asks first when changes would be lost. */
export function mayLeavePage() {
  if (!unsaved) return true
  if (!window.confirm('You have changes that are not saved. Leave without saving?')) return false
  setUnsavedChanges(false)
  return true
}
