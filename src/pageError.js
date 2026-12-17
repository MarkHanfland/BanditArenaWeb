const listeners = new Set()
let current = null
let gatewayStrikes = 0

/** Consecutive gateway failures before the banner shows. One-off 502s stay quiet. */
export const GATEWAY_STRIKES_BEFORE_BANNER = 3

const GATEWAY_CODES = new Set(['NETWORK', 'HTTP_502', 'HTTP_503', 'HTTP_504'])

export function isGatewayErrorCode(code) {
  const value = String(code || '')
  return GATEWAY_CODES.has(value) || /^HTTP_50[234]$/.test(value)
}

export function reportPageError(notice) {
  if (!notice || !notice.message) {
    gatewayStrikes = 0
    current = null
    listeners.forEach((listener) => listener(current))
    return
  }

  const next = {
    code: String(notice.code || 'REQUEST_FAILED'),
    message: String(notice.message),
  }

  if (isGatewayErrorCode(next.code)) {
    gatewayStrikes += 1
    if (gatewayStrikes < GATEWAY_STRIKES_BEFORE_BANNER) return
  } else {
    gatewayStrikes = 0
  }

  current = next
  listeners.forEach((listener) => listener(current))
}

export function clearPageError() {
  reportPageError(null)
}

/** A later successful API call clears a gateway banner and resets the strike counter. */
export function noteRequestSuccess() {
  gatewayStrikes = 0
  if (current && isGatewayErrorCode(current.code)) {
    reportPageError(null)
  }
}

export function subscribePageError(listener) {
  listeners.add(listener)
  listener(current)
  return () => listeners.delete(listener)
}

export function noticeFromAxios(error) {
  const status = error?.response?.status
  const data = error?.response?.data
  return {
    code: data?.code || (status ? `HTTP_${status}` : 'NETWORK'),
    message: data?.error || data?.message || error?.message || 'The request could not be completed.',
  }
}
