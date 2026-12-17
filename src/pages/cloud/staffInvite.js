const STORAGE_KEY = 'bandit.staffInviteToken'

/** Remember a staff invitation token from /accept-invite before sign-in redirects away. */
export function captureStaffInvite() {
  if (typeof window === 'undefined') return ''
  const path = window.location.pathname.replace(/\/$/, '')
  if (path === '/accept-invite') {
    const token = new URLSearchParams(window.location.search).get('token') || ''
    if (token) window.sessionStorage.setItem(STORAGE_KEY, token)
  }
  return window.sessionStorage.getItem(STORAGE_KEY) || ''
}

export function clearStaffInvite() {
  if (typeof window === 'undefined') return
  window.sessionStorage.removeItem(STORAGE_KEY)
  const path = window.location.pathname.replace(/\/$/, '')
  if (path === '/accept-invite') {
    window.history.replaceState({}, '', '/')
  }
}
