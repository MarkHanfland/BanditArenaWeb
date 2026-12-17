import { noticeFromAxios, noteRequestSuccess, reportPageError } from '../pageError.js'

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
 * Dead Cognito/JWT session → sign-in. API outages stay put.
 *
 * Best practice split:
 * - 401 or expired JWT: refresh once, retry the request, then sign-in if still dead.
 * - 502/503/504/network (gatewaySignIn): never treat as logout when a live token remains.
 *   Cognito is not refreshed for gateway blips — that was causing false login redirects.
 * - gatewaySignIn false: device offline / optional polls ignore gateway blips entirely.
 * @returns {'stay' | 'retry' | 'sign-in'}
 */
export async function recoverExpiredSession({
  status,
  alreadyRetried,
  refresh,
  signedIn,
  expired = () => false,
  gatewaySignIn = true,
}) {
  const gateway = gatewaySignIn && gatewayFailure(status)
  const tokenDead = expired()
  const liveToken = !tokenDead && typeof signedIn === 'function' && signedIn()

  // Gateway / network failure with a still-valid access token is an API problem, not auth.
  if (gateway && !tokenDead) {
    return liveToken ? 'stay' : 'sign-in'
  }

  const authish = status === 401 || tokenDead
  if (!authish) return 'stay'
  if (alreadyRetried) return 'sign-in'
  if (refresh) {
    const ok = await refresh()
    if (ok && signedIn()) return 'retry'
  }
  return 'sign-in'
}

/** One response path for every console client. Pages do not handle a dead session themselves. */
export function attachSessionRecovery(client, {
  refresh,
  signedIn,
  expired,
  onSignIn,
  applyAuthorization,
  reportErrors = true,
  gatewaySignIn = true,
}) {
  client.interceptors.response.use(
    (response) => {
      noteRequestSuccess()
      return response
    },
    async (error) => {
      const original = error.config
      const perRequestGateway = original?.gatewaySignIn
      const decision = await recoverExpiredSession({
        status: error.response?.status,
        alreadyRetried: Boolean(original?._authRetried),
        refresh,
        signedIn,
        expired,
        gatewaySignIn: perRequestGateway === undefined ? gatewaySignIn : Boolean(perRequestGateway),
      })
      if (!original || decision === 'stay') {
        const reportThis = original?.reportPageError
        if (reportErrors && reportThis !== false) reportPageError(noticeFromAxios(error))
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
