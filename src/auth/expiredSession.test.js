import test from 'node:test'
import assert from 'node:assert/strict'
import { jwtExpiryMs, recoverExpiredSession, sessionNeedsSignIn } from './expiredSession.js'

function token(exp, parts = 3) {
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url')
  if (parts === 2) return `${payload}.sig`
  return `header.${payload}.sig`
}

test('AUTH-009: an expired staff or player token needs sign-in', () => {
  const past = Math.floor(Date.now() / 1000) - 60
  const future = Math.floor(Date.now() / 1000) + 3600
  assert.equal(sessionNeedsSignIn(token(past)), true)
  assert.equal(sessionNeedsSignIn(token(future)), false)
  assert.equal(sessionNeedsSignIn(token(new Date(Date.now() - 1000).toISOString(), 2)), true)
  assert.equal(sessionNeedsSignIn('__bandit_local_auth_bypass__'), false)
  assert.ok(jwtExpiryMs(token(future)) > Date.now())
})

test('AUTH-009: gateway failures with a live token stay signed in (API outage ≠ logout)', async () => {
  const live = {
    alreadyRetried: false,
    refresh: async () => {
      throw new Error('refresh must not run for a live-token gateway blip')
    },
    signedIn: () => true,
    expired: () => false,
  }
  for (const status of [502, 503, 504, undefined]) {
    assert.equal(await recoverExpiredSession({ ...live, status }), 'stay', `status ${status}`)
  }
  assert.equal(await recoverExpiredSession({ ...live, status: 500 }), 'stay', 'an API error is the API answering')
  assert.equal(
    await recoverExpiredSession({
      status: 502,
      alreadyRetried: true,
      refresh: async () => true,
      signedIn: () => true,
      expired: () => false,
    }),
    'stay',
    'retried gateway failure still stays when the token is live',
  )
  assert.equal(
    await recoverExpiredSession({
      status: 502,
      alreadyRetried: false,
      refresh: async () => false,
      signedIn: () => false,
      expired: () => false,
    }),
    'sign-in',
    'gateway failure with no session still signs in',
  )
})

test('AUTH-009: device offline and optional polls stay signed in on gateway failure', async () => {
  const live = {
    alreadyRetried: false,
    refresh: async () => true,
    signedIn: () => true,
    expired: () => false,
    gatewaySignIn: false,
  }
  for (const status of [502, 503, 504, undefined]) {
    assert.equal(await recoverExpiredSession({ ...live, status }), 'stay', `status ${status}`)
  }
  assert.equal(
    await recoverExpiredSession({ ...live, status: 401 }),
    'retry',
    'a real 401 still refreshes when gatewaySignIn is off',
  )
  assert.equal(
    await recoverExpiredSession({ ...live, status: 401, alreadyRetried: true }),
    'sign-in',
    'a second 401 still signs in',
  )
})

test('AUTH-009: expired JWT or 401 refreshes once, then returns to sign-in', async () => {
  assert.equal(await recoverExpiredSession({ status: 200, alreadyRetried: false, refresh: async () => false, signedIn: () => false }), 'stay')
  assert.equal(await recoverExpiredSession({ status: 401, alreadyRetried: true, refresh: async () => true, signedIn: () => true }), 'sign-in')
  let calls = 0
  assert.equal(await recoverExpiredSession({
    status: 401,
    alreadyRetried: false,
    refresh: async () => {
      calls += 1
      return true
    },
    signedIn: () => true,
  }), 'retry')
  assert.equal(calls, 1)
  assert.equal(await recoverExpiredSession({
    status: 401,
    alreadyRetried: false,
    refresh: async () => false,
    signedIn: () => false,
  }), 'sign-in')
  assert.equal(
    await recoverExpiredSession({
      status: 502,
      alreadyRetried: false,
      expired: () => true,
      refresh: async () => true,
      signedIn: () => true,
    }),
    'retry',
    'an expired token still refreshes even when the transport looks like a gateway failure',
  )
  assert.equal(
    await recoverExpiredSession({
      status: 200,
      alreadyRetried: false,
      expired: () => true,
      refresh: async () => false,
      signedIn: () => false,
    }),
    'sign-in',
    'an expired token signs in even without a gateway status',
  )
})
