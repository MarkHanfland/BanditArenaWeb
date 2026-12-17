import assert from 'node:assert/strict'
import test from 'node:test'
import { isStaleSignedInError, signInReplacingStaleSession } from './staleSignIn.js'

const stale = Object.assign(new Error('There is already a signed in user.'), {
  name: 'UserAlreadyAuthenticatedException',
})

test('AUTH-009: a leftover local user is not another login', () => {
  assert.equal(isStaleSignedInError(stale), true)
  assert.equal(isStaleSignedInError(new Error('Incorrect username or password.')), false)
})

test('AUTH-009: an expired sign-in clears the local user and signs in once', async () => {
  const calls = []
  const result = await signInReplacingStaleSession(
    { username: 'mark', password: 'secret' },
    {
      signIn: async (input) => {
        calls.push(['signIn', input.username])
        if (calls.length === 1) throw stale
        return { isSignedIn: true }
      },
      signOut: async () => {
        calls.push(['signOut'])
      },
    },
  )
  assert.deepEqual(calls, [['signIn', 'mark'], ['signOut'], ['signIn', 'mark']])
  assert.equal(result.isSignedIn, true)
})

test('AUTH-009: a wrong password is not retried', async () => {
  let signOuts = 0
  await assert.rejects(
    () => signInReplacingStaleSession(
      { username: 'mark', password: 'nope' },
      {
        signIn: async () => {
          throw new Error('Incorrect username or password.')
        },
        signOut: async () => {
          signOuts += 1
        },
      },
    ),
    /Incorrect username or password/,
  )
  assert.equal(signOuts, 0)
})
