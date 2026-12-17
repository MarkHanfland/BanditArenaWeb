import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'

// The API client reads browser settings as it loads, and these tests pass their own calls in.
register(`data:text/javascript,${encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  return spec.endsWith('/api/cloud') ? { url: 'data:text/javascript,export const getMachineCommand=null,sendMachineCommand=null', shortCircuit: true } : next(spec, ctx)
}`)}`)
const { askMachine, startOnMachine } = await import('./machineStart.js')

const seat = { venueId: 'v', instanceId: 'm', reservationId: 's', playerName: 'Alex', machineName: 'TR-01' }
const run = (statuses, over = {}) => {
  const left = [...statuses]
  return startOnMachine(seat, {
    send: async () => ({ data: { command: { commandId: 'c', status: 'queued' } } }),
    read: async () => ({ data: { command: { commandId: 'c', status: 'queued', ...(left.shift() || {}) } } }),
    wait: async () => {},
    ...over,
  })
}

test('UI-022: a start is reported only when the machine says it started', async () => {
  assert.deepEqual(await run([{}, { status: 'applied' }]), { ok: true, message: 'Session started for Alex on TR-01' })
  assert.deepEqual(await run([{ status: 'refused', detail: 'The barrier is not inflated' }]), {
    ok: false, message: 'TR-01 did not start: The barrier is not inflated',
  })
  assert.match((await run([{ status: 'expired' }])).message, /has not answered/)
  assert.match((await run([])).message, /has not answered/)
  assert.deepEqual(await run([], { send: async () => ({ error: 'Check the Player in first.' }) }), { ok: false, message: 'Check the Player in first.' })
})

test('UI-018: a stop says what the machine did, and an unconfirmed stop is an error', async () => {
  const stop = async (statuses) => {
    const left = [...statuses]
    const asked = await askMachine('v', 'm', { type: 'safety-stop' }, { machineName: 'Bay 1' }, {
      send: async () => ({ data: { command: { commandId: 'c', status: 'queued' } } }),
      read: async () => ({ data: { command: { status: 'queued', ...(left.shift() || {}) } } }),
      wait: async () => {},
    })
    return [asked.note, await asked.answered]
  }
  const [sent, done] = await stop([{ status: 'applied' }])
  assert.equal(sent.severity, 'info')
  assert.deepEqual(done, { severity: 'success', text: 'Bay 1 is stopped.' })
  assert.equal((await stop([{ status: 'refused', detail: 'No belt' }]))[1].text, 'Bay 1 did not stop: No belt')
  const silent = (await stop([]))[1]
  assert.equal(silent.severity, 'error')
  assert.match(silent.text, /has not confirmed the stop\. Go to it now/)
})
