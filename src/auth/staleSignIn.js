/** Amplify blocks sign-in when this browser still has the previous user. That is not another person. */
export function isStaleSignedInError(error) {
  const message = String(error?.message || '')
  return error?.name === 'UserAlreadyAuthenticatedException'
    || message.includes('already a signed in user')
}

/**
 * An expired console sign-in leaves the previous user in this tab.
 * Clear that local session and sign in again. One retry only.
 */
export async function signInReplacingStaleSession(input, { signIn, signOut }) {
  try {
    return await signIn(input)
  } catch (error) {
    if (!isStaleSignedInError(error)) throw error
    try {
      await signOut()
    } catch {
      // Cognito may already have dropped the session. The local user still has to go.
    }
    try {
      return await signIn(input)
    } catch (retryError) {
      if (!isStaleSignedInError(retryError)) throw retryError
      const expired = new Error('Your previous sign-in expired. Sign in again.')
      expired.name = 'UserAlreadyAuthenticatedException'
      throw expired
    }
  }
}
