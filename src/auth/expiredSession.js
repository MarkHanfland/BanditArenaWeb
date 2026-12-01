import { noticeFromAxios, reportPageError } from '../pageError.js'

/** A staff or player JWT whose exp has passed. Cognito uses numeric exp; the player portal uses an ISO string. */
export function jwtExpiryMs(token) {
  const parts = String(token || '').split('.')
  const body = parts.length >= 3 ? parts[1] : parts[0]
  if (!body) return null
  try {
    const base64 = body.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const payload = JSON.parse(globalThis.atob(padded))
    if (typeof payload?.exp === 'number') return payload.exp * 1000
    const parsed = Date.parse(payload?.exp || '')
    return Number.isFinite(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function sessionNeedsSignIn(token, now = Date.now()) {
  const exp = jwtExpiryMs(token)
  return exp !== null && exp <= now
}

/** No answer from the API itself: a gateway error, a timeout, or no network. */
export function gatewayFailure(status) {
  return status == null || status === 502 || status === 503 || status === 504
}

/**
 * A 401 is a dead session, and so is a gateway failure once the token has expired: the console
 * cannot tell the two apart and must not leave the user on an error. Refresh once; if that does
 * not produce a token, leave for sign-in.
 * @returns {'stay' | 'retry' | 'sign-in'}
 */
export async function recoverExpiredSession({ status, alreadyRetried, refresh, signedIn, expired = () => false }) {
  if (alreadyRetried) return 'stay'
  if (status !== 401 && !(gatewayFailure(status) && expired())) return 'stay'
  if (refresh) {
    const ok = await refresh()
    if (ok && signedIn()) return 'retry'
  }
  return 'sign-in'
}

/** One response path for every console client. Pages do not handle a dead session themselves. */
export function attachSessionRecovery(client, { refresh, signedIn, expired, onSignIn, applyAuthorization, reportErrors = true }) {
  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config
      const decision = await recoverExpiredSession({
        status: error.response?.status,
        alreadyRetried: Boolean(original?._authRetried),
        refresh,
        signedIn,
        expired,
      })
      if (!original || decision === 'stay') {
        if (reportErrors) reportPageError(noticeFromAxios(error))
        return Promise.reject(error)
      }
      original._authRetried = true
      if (decision === 'retry') {
        applyAuthorization(original)
        return client(original)
      }
      // Sign-in replaces the page, so the failed request is not reported on it.
      reportPageError(null)
      onSignIn()
      return Promise.reject(error)
    },
  )
}
