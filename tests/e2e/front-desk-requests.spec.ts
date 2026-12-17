import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { createCloudFixture, mockConsoleApis } from '../helpers/mockApis';

// Cloud reads whose minimum role is Venue Administrator (BanditArenaCloud route policy).
const VENUE_ADMIN_READS = [/^\/sessions$/, /^\/media$/, /^\/incidents$/, /^\/users\/[^/]+\/sessions$/];

test('Front Desk pages make no request the API would refuse', async ({ page }) => {
  await mockConsoleApis(page, createCloudFixture());
  const refused: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith('/api/') || request.method() !== 'GET') return;
    const path = url.pathname.replace(/^\/api/, '');
    if (VENUE_ADMIN_READS.some((pattern) => pattern.test(path))) refused.push(path);
  });

  await signInAs(page, 'frontDesk');
  await expect(page.getByTestId('venue-dashboard')).toBeVisible();
  // The machine detail needs a Venue Administrator, so the card does not open it.
  await page.getByTestId('venue-machine-i1').click();
  await expect(page.getByTestId('machine-detail')).toHaveCount(0);
  await page.getByTestId('menu-users').click();
  await page.locator('[data-testid^="user-details-"]').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByTestId('user-detail-open-session-history')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('[data-testid^="session-history-"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="suspend-"], [data-testid^="activate-"], [data-testid^="revoke-"]')).toHaveCount(0);
  await page.getByTestId('menu-incidents').click();
  await page.getByTestId('menu-reservations').click();
  await expect(page.getByRole('heading', { name: 'Reservations' })).toBeVisible();

  expect(refused).toEqual([]);
  await expect(page.getByTestId('page-error')).toHaveCount(0);
});
