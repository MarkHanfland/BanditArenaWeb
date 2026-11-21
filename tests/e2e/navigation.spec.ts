import { expect, test } from '@playwright/test';
import { signInAsVenueAdmin } from '../helpers/auth';
import { mockCloudApi, createCloudFixture } from '../helpers/mockApis';
import { expandAllMenuGroups, expandMenuGroup, openMenuItem } from '../helpers/menuNav';

test('the console has no local device menu', async ({ page }) => {
  await mockCloudApi(page, createCloudFixture());
  await signInAsVenueAdmin(page);

  await expect(page.getByRole('heading', { name: 'Venue dashboard' })).toBeVisible();
  await expect(page.getByTestId('menu-group-local')).toHaveCount(0);
  await expect(page.getByTestId('header-local-offline')).toHaveCount(0);
  await expect(page.getByTestId('device-status-bar')).toHaveCount(0);

  await openMenuItem(page, 'operations', 'menu-users');
  await expect(page.getByRole('heading', { name: 'Enrollment / Check-In' })).toBeVisible();
});

test('venue admin can open cloud pillar pages from the sidebar', async ({ page }) => {
  await signInAsVenueAdmin(page);

  await expect(page.getByTestId('menu-group-toggle-operations')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('heading', { name: 'Venue dashboard' })).toBeVisible();
  await expect(page.getByTestId('menu-group-local')).toHaveCount(0);

  await openMenuItem(page, 'operations', 'menu-users');
  await expect(page.getByRole('heading', { name: 'Enrollment / Check-In' })).toBeVisible();

  await openMenuItem(page, 'content', 'menu-media');
  await expect(page.getByTestId('menu-media')).toBeVisible();
  await expect(page.getByTestId('menu-group-toggle-device-fleet')).toHaveCount(0);
});

test('menu pillars are collapsible; venue home opens Operations', async ({ page }) => {
  await signInAsVenueAdmin(page);

  await expect(page.getByTestId('menu-group-local')).toHaveCount(0);
  await expect(page.getByTestId('menu-group-toggle-operations')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('menu-venue')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('menu-group-toggle-content')).toHaveAttribute('aria-expanded', 'false');

  await expandMenuGroup(page, 'content');
  await expect(page.getByTestId('menu-media')).toBeVisible();
  await page.getByTestId('menu-group-toggle-content').click();
  await expect(page.getByTestId('menu-group-toggle-content')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('menu-media')).toHaveCount(0);

  await expandAllMenuGroups(page);
  await expect(page.getByTestId('menu-users')).toBeVisible();
  await expect(page.getByTestId('menu-billing')).toHaveCount(0);
  await expect(page.getByTestId('menu-sessions')).toBeVisible();
  await expect(page.getByTestId('menu-sessions')).toBeEnabled();
  await expect(page.getByTestId('menu-sessions')).toHaveAttribute('data-implemented', 'true');
  for (const groupId of ['device-fleet', 'business', 'analytics', 'administration']) {
    await expect(page.getByTestId(`menu-group-toggle-${groupId}`)).toHaveCount(0);
  }
  await expect(page.getByTestId('menu-service-logs')).toHaveCount(0);
});
