import { expect, test } from '@playwright/test';
import { signInAsVenueAdmin } from '../helpers/auth';
import { mockConsoleApis } from '../helpers/mockApis';

test('venue administration is on the cloud console', async ({ page }) => {
  await mockConsoleApis(page);
  await signInAsVenueAdmin(page);
  await expect(page.getByRole('heading', { name: 'Venue dashboard' })).toBeVisible();
  await expect(page.getByTestId('menu-dashboard')).toHaveCount(0);
  await expect(page.getByTestId('menu-config')).toHaveCount(0);
  await expect(page.getByTestId('safety-control')).toHaveCount(0);
});
