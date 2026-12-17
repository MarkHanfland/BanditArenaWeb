import { expect, test } from '@playwright/test';
import { mockConsoleApis } from '../helpers/mockApis';

/**
 * AUTH-009: when the login expires while the gateway is down, the console's refresh calls get
 * gateway errors instead of a 401. The console returns to the login screen rather than showing
 * the 502.
 */
test('an expired login while the gateway is down returns to the login screen, not a 502', async ({ page }) => {
  await mockConsoleApis(page);
  let gatewayDown = false;
  await page.route('**/api/**', (route) => (gatewayDown
    ? route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ message: 'Bad Gateway' }) })
    : route.fallback()));

  await page.goto('/?e2eAuthBypass=true&e2eTokenTtl=5');
  await page.getByTestId('login-username').fill('test-venue-admin');
  await page.getByTestId('login-password').fill('e2e-bypass');
  await page.getByLabel('Role').click();
  await page.getByRole('option', { name: 'Venue Admin' }).click();
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('sign-out')).toBeVisible();

  gatewayDown = true;
  await expect(page.getByTestId('login-username')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('page-error')).toHaveCount(0);
  await expect(page.getByText('Bad Gateway')).toHaveCount(0);
});

test('a gateway outage with a live login is shown, and the console stays signed in', async ({ page }) => {
  await mockConsoleApis(page);
  let gatewayDown = false;
  await page.route('**/api/**', (route) => (gatewayDown
    ? route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ message: 'Bad Gateway' }) })
    : route.fallback()));
  await page.goto('/?e2eAuthBypass=true&e2eTokenTtl=3600');
  await page.getByTestId('login-username').fill('test-venue-admin');
  await page.getByTestId('login-password').fill('e2e-bypass');
  await page.getByLabel('Role').click();
  await page.getByRole('option', { name: 'Venue Admin' }).click();
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('venue-dashboard')).toBeVisible();
  gatewayDown = true;
  // One failed call stays quiet. An outage does not.
  await expect(page.getByTestId('page-error')).toContainText('Bad Gateway', { timeout: 20_000 });
  await expect(page.getByTestId('sign-out')).toBeVisible();
});
