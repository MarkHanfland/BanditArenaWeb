import test from 'node:test'
import assert from 'node:assert/strict'
import { MENU_LEAF_CATALOG } from '../../nav/consoleMenu.js'
import { getAllowedMenuIds } from '../../auth/rolePermissions.js'

test('venue simulator menu is implemented and cloud-admin only', () => {
  const leaf = MENU_LEAF_CATALOG.find((l) => l.id === 'venue-simulator')
  assert.ok(leaf)
  assert.equal(leaf.implemented, true)
  assert.equal(leaf.scope, 'root')
  assert.ok(leaf.policyProfiles.includes('home'))
  assert.ok(leaf.policyProfiles.includes('booking'))

  const admin = new Set(getAllowedMenuIds({ groups: ['bandit-cloud-admin'] }))
  assert.ok(admin.has('venue-simulator'))

  const owner = new Set(getAllowedMenuIds({ groups: ['bandit-account-owner'] }))
  assert.equal(owner.has('venue-simulator'), false)

  const venueAdmin = new Set(getAllowedMenuIds({ groups: ['bandit-venue-admin'] }))
  assert.equal(venueAdmin.has('venue-simulator'), false)
})

test('venue simulator cloud client exposes saved configuration APIs', async () => {
  const { readFile } = await import('node:fs/promises')
  const { fileURLToPath } = await import('node:url')
  const { dirname, join } = await import('node:path')
  const here = dirname(fileURLToPath(import.meta.url))
  const client = await readFile(join(here, '../../api/cloud/client.js'), 'utf8')
  const index = await readFile(join(here, '../../api/cloud/index.js'), 'utf8')
  for (const name of [
    'listVenueSimulatorConfigs',
    'saveVenueSimulatorConfig',
    'deleteVenueSimulatorConfig',
    'tickVenueSimulatorRun',
    'controlVenueSimulatorRun',
    'injectVenueSimulatorEvent',
  ]) {
    assert.match(client, new RegExp(`export async function ${name}`))
    assert.match(index, new RegExp(name))
  }
})

test('venue simulator page filters config fields by venue mode', async () => {
  const { readFile } = await import('node:fs/promises')
  const { fileURLToPath } = await import('node:url')
  const { dirname, join } = await import('node:path')
  const here = dirname(fileURLToPath(import.meta.url))
  const page = await readFile(join(here, './VenueSimulatorPage.jsx'), 'utf8')
  assert.match(page, /function appliesToMode/)
  assert.match(page, /filter\(\(field\) => appliesToMode\(field, modeId\)\)/)
  assert.match(page, /INJECT_ACTIONS\.filter\(\(item\) => appliesToMode\(item, activeModeId\)\)/)
  assert.match(page, /inFlight/)
  assert.match(page, /Live tick failed/)
  assert.match(page, /onPlaybookChange/)
  assert.match(page, /Built-in/)
  assert.match(page, /ListSubheader/)
  assert.match(page, /restoredClock/)
  assert.match(page, /active\.config/)
})

test('venue simulator client times out just inside the API Gateway cap', async () => {
  const { readFile } = await import('node:fs/promises')
  const { fileURLToPath } = await import('node:url')
  const { dirname, join } = await import('node:path')
  const here = dirname(fileURLToPath(import.meta.url))
  const client = await readFile(join(here, '../../api/cloud/client.js'), 'utf8')
  // API Gateway REST cuts the integration at 29 s. Waiting longer only hides a 504 behind
  // a spinner, so the client must fail at or under that.
  const match = client.match(/SIMULATOR_TIMEOUT_MS\s*=\s*(\d+)/)
  assert.ok(match, 'client should define SIMULATOR_TIMEOUT_MS')
  const timeoutMs = Number(match[1])
  assert.ok(timeoutMs > 5000, `timeout ${timeoutMs} is too short for a simulator call`)
  assert.ok(timeoutMs <= 29000, `timeout ${timeoutMs} exceeds the 29 s API Gateway cap`)
  assert.match(client, /tickVenueSimulatorRun[\s\S]*timeout:\s*SIMULATOR_TIMEOUT_MS/)
})

test('reset is driven to completion because the server answers in instalments', async () => {
  const { readFile } = await import('node:fs/promises')
  const { fileURLToPath } = await import('node:url')
  const { dirname, join } = await import('node:path')
  const here = dirname(fileURLToPath(import.meta.url))
  const client = await readFile(join(here, '../../api/cloud/client.js'), 'utf8')
  const page = await readFile(join(here, 'VenueSimulatorPage.jsx'), 'utf8')
  assert.match(client, /resetVenueSimulatorRunFully/)
  assert.match(client, /complete\s*!==\s*false/)
  assert.match(page, /resetVenueSimulatorRunFully\(runId\)/)
})

test('the live tick loop backs off, gives up, and holds while the tab is hidden', async () => {
  const { readFile } = await import('node:fs/promises')
  const { fileURLToPath } = await import('node:url')
  const { dirname, join } = await import('node:path')
  const here = dirname(fileURLToPath(import.meta.url))
  const page = await readFile(join(here, 'VenueSimulatorPage.jsx'), 'utf8')
  // A failing tick must not become a one-per-second error loop.
  assert.match(page, /TICK_MAX_FAILURES/)
  assert.match(page, /TICK_BACKOFF_CEILING_MS/)
  assert.match(page, /document\.hidden/)
  assert.match(page, /visibilitychange/)
  // No bare setInterval driving the run any more.
  assert.equal(/setInterval\(/.test(page), false, 'the tick loop should self-schedule')
  // A tick the server refused because another holds the run's lease must wait the lease out.
  assert.match(page, /tickBusy/)
  assert.match(page, /retryAfterMs/)
})
