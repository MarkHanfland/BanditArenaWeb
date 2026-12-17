import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { createCloudFixture, mockConsoleApis } from '../helpers/mockApis';

test('FR-SW-SAFE-015 / FR-SW-CFG-012: a Venue Administrator sets the reset rule and the speed limit', async ({ page }) => {
  const fixture = createCloudFixture();
  await mockConsoleApis(page, fixture);
  const patches: Array<Record<string, unknown>> = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && /\/venues\/[^/]+$/.test(new URL(request.url()).pathname)) {
      patches.push(request.postDataJSON());
    }
  });
  await signInAs(page, 'venueAdmin');
  await page.getByTestId('menu-venue-configuration').click();

  await expect(page.getByTestId('venue-configuration-safety-reset')).toHaveValue('operator');
  await expect(page.getByTestId('venue-configuration-safety-hold')).toHaveCount(0);
  await expect(page.getByTestId('venue-configuration-max-speed')).toHaveValue('');

  await page.getByRole('combobox', { name: 'Who can reset a safety stop' }).click();
  await page.getByRole('option', { name: 'Player or staff, after a fall' }).click();
  await page.getByRole('combobox', { name: 'Stand still for' }).click();
  await page.getByRole('option', { name: '5 seconds' }).click();
  await page.getByTestId('venue-configuration-max-speed').fill('0.2');
  await expect(page.getByTestId('venue-configuration-save')).toBeDisabled();
  await page.getByTestId('venue-configuration-max-speed').fill('2.5');
  await expect(page.getByTestId('venue-configuration')).toContainText('5.6 mph');
  await page.getByTestId('venue-configuration-save').click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('saved');
  expect(patches.at(-1)).toMatchObject({ safetyStopReset: 'player_or_operator', safetyStopResetHoldSeconds: 5, maxPlayerSpeedMps: 2.5 });

  // Saved values come back, and an unrelated save does not send them again.
  await expect(page.getByTestId('venue-configuration-safety-reset')).toHaveValue('player_or_operator');
  await page.getByTestId('venue-configuration-save').click();
  await expect.poll(() => patches.length).toBe(2);
  expect(patches[1]).not.toHaveProperty('safetyStopReset');
  expect(patches[1]).not.toHaveProperty('maxPlayerSpeedMps');
});

test('FR-SW-CFG-013: a Venue Administrator sets the cancellation policy', async ({ page }) => {
  const fixture = createCloudFixture();
  await mockConsoleApis(page, fixture);
  const patches: Array<Record<string, unknown>> = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && /\/venues\/[^/]+$/.test(new URL(request.url()).pathname)) {
      patches.push(request.postDataJSON());
    }
  });
  await signInAs(page, 'venueAdmin');
  await page.getByTestId('menu-venue-configuration').click();
  await page.setViewportSize({ width: 390, height: 844 });

  await expect(page.getByTestId('venue-configuration-cancel-until')).toHaveValue('day_before');
  await expect(page.getByTestId('venue-configuration-late-individual')).toHaveValue('24');
  await page.getByRole('combobox', { name: 'Players can cancel' }).click();
  await page.getByRole('option', { name: 'Until the start time' }).click();
  await page.getByTestId('venue-configuration-late-individual').fill('200');
  await expect(page.getByTestId('venue-configuration-save')).toBeDisabled();
  await page.getByTestId('venue-configuration-late-individual').fill('12');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByTestId('venue-configuration-save').click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('saved');
  expect(patches.at(-1)?.reservationPolicy).toEqual({ playerCancelUntil: 'start_time', individualHoldHours: 12 });
  await expect(page.getByTestId('venue-configuration-cancel-until')).toHaveValue('start_time');

  // A Theme Park venue has no bookings to cancel.
  await page.getByRole('combobox', { name: 'Venue mode' }).click();
  await page.getByRole('option', { name: 'Theme Park' }).click();
  await expect(page.getByTestId('venue-configuration-cancel-until')).toHaveCount(0);
});
