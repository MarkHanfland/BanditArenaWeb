import { expect, test } from '@playwright/test';
import { signInAsVenueAdmin } from '../helpers/auth';
import { mockConsoleApis } from '../helpers/mockApis';
import { expandAllMenuGroups, expandMenuGroup, openMenuItem } from '../helpers/menuNav';

test('the console has no local device menu', async ({ page }) => {
  await mockConsoleApis(page);
  await signInAsVenueAdmin(page);

  await expect(page.getByRole('heading', { name: 'Venue Dashboard' })).toBeVisible();
  await expect(page.getByTestId('menu-group-local')).toHaveCount(0);
  await expect(page.getByTestId('header-local-offline')).toHaveCount(0);
  await expect(page.getByTestId('device-status-bar')).toHaveCount(0);

  await openMenuItem(page, 'venue', 'menu-users');
  await expect(page.getByRole('heading', { name: 'Enrollment / Check-In' })).toBeVisible();
});

test('venue admin can open cloud pillar pages from the sidebar', async ({ page }) => {
  await mockConsoleApis(page);
  await signInAsVenueAdmin(page);

  await expect(page.getByTestId('menu-group-toggle-venue')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('heading', { name: 'Venue Dashboard' })).toBeVisible();
  await expect(page.getByTestId('menu-group-local')).toHaveCount(0);

  await openMenuItem(page, 'venue', 'menu-users');
  await expect(page.getByRole('heading', { name: 'Enrollment / Check-In' })).toBeVisible();

  await openMenuItem(page, 'venue', 'menu-media');
  await expect(page.getByTestId('menu-media')).toBeVisible();
  await expect(page.getByTestId('menu-group-toggle-fleet')).toHaveCount(0);
});

test('menu pillars are collapsible; venue home opens This venue', async ({ page }) => {
  await mockConsoleApis(page);
  await signInAsVenueAdmin(page);

  await expect(page.getByTestId('menu-group-local')).toHaveCount(0);
  await expect(page.getByTestId('menu-group-toggle-venue')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('menu-venue')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('menu-media')).toBeVisible();
  await page.getByTestId('menu-group-toggle-venue').click();
  await expect(page.getByTestId('menu-group-toggle-venue')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('menu-media')).toHaveCount(0);

  await expandAllMenuGroups(page);
  await expect(page.getByTestId('menu-users')).toBeVisible();
  await expect(page.getByTestId('menu-billing')).toHaveCount(0);
  await expect(page.getByTestId('menu-sessions')).toBeVisible();
  await expect(page.getByTestId('menu-sessions')).toBeEnabled();
  await expect(page.getByTestId('menu-sessions')).toHaveAttribute('data-implemented', 'true');
  // Admin Center holds only Staff & roles for a Venue Administrator.
  await expect(page.getByTestId('menu-staff')).toBeVisible();
  await expect(page.getByTestId('menu-media-catalog')).toHaveCount(0);
  await expect(page.getByTestId('menu-group-toggle-fleet')).toHaveCount(0);
  await expect(page.getByTestId('menu-service-logs')).toHaveCount(0);
});
