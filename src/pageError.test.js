import test from 'node:test'
import assert from 'node:assert/strict'
import {
  GATEWAY_STRIKES_BEFORE_BANNER,
  clearPageError,
  isGatewayErrorCode,
  noteRequestSuccess,
  reportPageError,
  subscribePageError,
} from './pageError.js'

test('gateway codes are recognized for soft banner handling', () => {
  assert.equal(isGatewayErrorCode('HTTP_502'), true)
  assert.equal(isGatewayErrorCode('HTTP_503'), true)
  assert.equal(isGatewayErrorCode('NETWORK'), true)
  assert.equal(isGatewayErrorCode('HTTP_401'), false)
})

test('gateway errors wait for repeated failures before showing a banner', () => {
  clearPageError()
  const seen = []
  const unsubscribe = subscribePageError((notice) => {
    if (notice) seen.push(notice.code)
  })
  for (let i = 0; i < GATEWAY_STRIKES_BEFORE_BANNER - 1; i += 1) {
    reportPageError({ code: 'HTTP_502', message: 'Bad Gateway' })
  }
  assert.deepEqual(seen, [])
  reportPageError({ code: 'HTTP_502', message: 'Bad Gateway' })
  assert.deepEqual(seen, ['HTTP_502'])
  unsubscribe()
  clearPageError()
})

test('a successful request clears a gateway banner', () => {
  clearPageError()
  let current = null
  const unsubscribe = subscribePageError((notice) => {
    current = notice
  })
  for (let i = 0; i < GATEWAY_STRIKES_BEFORE_BANNER; i += 1) {
    reportPageError({ code: 'HTTP_502', message: 'Bad Gateway' })
  }
  assert.equal(current?.code, 'HTTP_502')
  noteRequestSuccess()
  assert.equal(current, null)
  unsubscribe()
  clearPageError()
})

test('non-gateway errors still show immediately', () => {
  clearPageError()
  let current = null
  const unsubscribe = subscribePageError((notice) => {
    current = notice
  })
  reportPageError({ code: 'HTTP_400', message: 'Bad request' })
  assert.equal(current?.code, 'HTTP_400')
  unsubscribe()
  clearPageError()
})
