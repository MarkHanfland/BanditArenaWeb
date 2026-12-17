import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { mockConsoleApis } from '../helpers/mockApis';
import { openMenuItem } from '../helpers/menuNav';

// FR-SW-CFG-011: the Venue Simulator belongs to the Cloud Administrator.
test('a Cloud Administrator opens the Venue Simulator', async ({ page }) => {
  await mockConsoleApis(page);
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await openMenuItem(page, 'organization', 'menu-venue-simulator');
  await expect(page.getByRole('heading', { name: 'Venue Simulator' })).toBeVisible();
  await expect(page.getByTestId('venue-simulator-config')).toBeVisible();
  await expect(page.getByTestId('venue-simulator-start')).toBeVisible();
});

test('an Account Owner does not see the Venue Simulator', async ({ page }) => {
  await mockConsoleApis(page);
  await signInAs(page, 'accountOwner', { cloudConsole: true });
  await expect(page.getByTestId('menu-group-toggle-organization')).toBeVisible();
  await expect(page.getByTestId('menu-venue-simulator')).toHaveCount(0);
});
