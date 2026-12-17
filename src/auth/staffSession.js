const KEY = 'bandit.staffSessionGeneration'

let adopting = false

export function rememberStaffSession(generation) {
  if (generation == null || typeof window === 'undefined') return
  window.sessionStorage.setItem(KEY, String(generation))
}

export function beginStaffSessionAdopt() {
  adopting = true
}

export function endStaffSessionAdopt() {
  adopting = false
}

/** True when another sign-in on this account ended this browser session. */
export function staffSessionIsStale(generation) {
  if (generation == null || typeof window === 'undefined') return false
  if (adopting) {
    rememberStaffSession(generation)
    return false
  }
  const stored = window.sessionStorage.getItem(KEY)
  if (!stored) {
    rememberStaffSession(generation)
    return false
  }
  return Number(generation) > Number(stored)
}
