import { expect, test } from '@playwright/test'

const TEST_VENUE = 'Level 5 Venue A1'

/**
 * A running BanditArena publishes presence and snapshots to the cloud, and the venue
 * dashboard shows them. Start the machine first (provisioned into Venue A1), then:
 *
 *   $env:BANDIT_E2E_PASSWORD = '<test-venue-admin password>'
 *   $env:BANDIT_E2E_MACHINE_ID = '<instanceId>'
 *   $env:BANDIT_E2E_REMOTE_STOP = '1'   # optional: send Safety Stop, then release it with Safety Start
 *   npx playwright test -c playwright.live.config.ts venue-dashboard-link
 */
test('venue dashboard shows a live machine link', async ({ page }) => {
  const password = process.env.BANDIT_E2E_PASSWORD
  const machineId = process.env.BANDIT_E2E_MACHINE_ID
  test.skip(!password || !machineId, 'Set BANDIT_E2E_PASSWORD and BANDIT_E2E_MACHINE_ID')
  const username = process.env.BANDIT_E2E_USERNAME || 'test-venue-admin'
  const shots = process.env.BANDIT_E2E_SCREENSHOT_DIR || 'test-results'

  await page.goto('/')
  await page.locator('input[name="username"]').fill(username)
  await page.locator('input[name="password"]').fill(password!)
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page.getByTestId('venue-banner')).toContainText(TEST_VENUE, { timeout: 30_000 })
  await expect(page.getByTestId('venue-dashboard')).toBeVisible({ timeout: 30_000 })

  const card = page.getByTestId(`venue-machine-${machineId}`)
  await expect(card).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId(`venue-link-${machineId}`)).toContainText('Link up', { timeout: 30_000 })
  await expect(card).toContainText(/Heard from/)
  await page.screenshot({ path: `${shots}/01-venue-dashboard.png`, fullPage: true })

  await page.getByTestId(`venue-open-machine-${machineId}`).click()
  const detail = page.getByTestId('machine-detail')
  await expect(detail).toContainText('Link up', { timeout: 15_000 })
  // The machine posts its service list on connect, so an idle machine still fills this in.
  await expect(page.getByTestId('machine-services')).toContainText('TreadmillController', { timeout: 30_000 })
  await page.screenshot({ path: `${shots}/02-machine-detail.png`, fullPage: true })

  if (process.env.BANDIT_E2E_REMOTE_STOP === '1') {
    await page.getByTestId(`venue-safety-stop-${machineId}`).click()
    await expect(page.getByTestId('venue-command-note')).toContainText('Safety stop sent', { timeout: 15_000 })
    // The machine applies the stop on its next ping and posts a SAFETY_STOP snapshot.
    await expect(detail).toContainText('Safety Stop', { timeout: 45_000 })
    await expect(page.getByTestId('machine-events')).toContainText('safety stop', { timeout: 15_000 })
    await page.screenshot({ path: `${shots}/03-remote-safety-stop.png`, fullPage: true })

    await page.getByTestId(`venue-safety-start-${machineId}`).click({ timeout: 30_000 })
    await page.getByTestId('safety-start-confirm').click()
    await expect(page.getByTestId('venue-command-note')).toContainText('Safety start sent', { timeout: 15_000 })
    await expect(page.getByTestId(`venue-link-${machineId}`)).not.toContainText('Safety Stop', { timeout: 45_000 })
    await page.screenshot({ path: `${shots}/04-remote-safety-start.png`, fullPage: true })
  }
})
