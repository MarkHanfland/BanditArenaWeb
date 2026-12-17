import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { createCloudFixture, mockConsoleApis } from '../helpers/mockApis';

/** Opens one section of Venue Settings and records every save the page sends. */
async function openSettings(page, section: string) {
  const patches: Array<Record<string, unknown>> = [];
  await mockConsoleApis(page, createCloudFixture());
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && /\/venues\/[^/]+$/.test(new URL(request.url()).pathname)) {
      patches.push(request.postDataJSON());
    }
  });
  await signInAs(page, 'venueAdmin');
  await page.getByTestId('menu-venue-configuration').click();
  await page.getByTestId(`settings-tab-${section}`).click();
  return patches;
}

const save = (page) => page.getByTestId('venue-configuration-save');

test('FR-SW-SAFE-015 / FR-SW-CFG-012: a Venue Administrator sets the reset rule and the speed limit', async ({ page }) => {
  const patches = await openSettings(page, 'safety');
  await expect(page.getByTestId('venue-configuration-safety-reset')).toHaveValue('operator');
  await expect(page.getByTestId('venue-configuration-safety-hold')).toHaveCount(0);
  await expect(page.getByTestId('venue-configuration-max-speed')).toHaveValue('');
  await expect(save(page)).toBeDisabled();

  await page.getByRole('combobox', { name: 'Who can reset a safety stop' }).click();
  await page.getByRole('option', { name: 'Player or staff, after a fall' }).click();
  await page.getByRole('combobox', { name: 'Stand still for' }).click();
  await page.getByRole('option', { name: '5 seconds' }).click();
  await page.getByTestId('venue-configuration-max-speed').fill('0.2');
  await expect(save(page)).toBeDisabled();
  // Either unit can be typed, and the limit is stored in metres per second.
  await page.getByTestId('venue-configuration-max-speed-mph').fill('5.6');
  await expect(page.getByTestId('venue-configuration-max-speed')).toHaveValue('2.5');
  await save(page).click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('Safety saved');
  expect(patches).toEqual([{ safetyStopReset: 'player_or_operator', safetyStopResetHoldSeconds: 5, maxPlayerSpeedMps: 2.5 }]);

  // Saved values come back, and there is nothing left to save.
  await expect(page.getByTestId('venue-configuration-safety-reset')).toHaveValue('player_or_operator');
  await expect(save(page)).toBeDisabled();
});

test('FR-SW-CFG-013: a Venue Administrator sets the cancellation policy on a phone', async ({ page }) => {
  const patches = await openSettings(page, 'cancellations');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('venue-configuration-cancel-until')).toHaveValue('day_before');
  await expect(page.getByTestId('venue-configuration-late-individual')).toHaveValue('24');
  await page.getByRole('combobox', { name: 'Players can cancel' }).click();
  await page.getByRole('option', { name: 'Until the start time' }).click();
  await page.getByTestId('venue-configuration-late-individual').fill('200');
  await expect(save(page)).toBeDisabled();
  await page.getByTestId('venue-configuration-late-individual').fill('12');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await save(page).click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('Cancellations saved');
  expect(patches).toEqual([{ reservationPolicy: { playerCancelUntil: 'start_time', individualHoldHours: 12 } }]);
});

test('FR-SW-UI-022: work that is not saved is marked, kept between sections, and not lost without a question', async ({ page }) => {
  const patches = await openSettings(page, 'booking');
  await page.getByTestId('venue-configuration-turnover').fill('12');
  await page.getByTestId('settings-tab-safety').click();
  await page.getByTestId('venue-configuration-max-speed').fill('3');
  await expect(page.getByTestId('settings-tab-booking')).toContainText('not saved');
  await save(page).click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('Safety saved');
  // One section's save neither sends nor drops the other's work.
  expect(patches).toEqual([{ maxPlayerSpeedMps: 3 }]);
  await page.getByTestId('settings-tab-booking').click();
  await expect(page.getByTestId('venue-configuration-turnover')).toHaveValue('12');

  const questions: string[] = [];
  let answer = false;
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    return answer ? dialog.accept() : dialog.dismiss();
  });
  await page.getByTestId('menu-incidents').click();
  await expect(page.getByTestId('venue-configuration-turnover')).toHaveValue('12');
  answer = true;
  await page.getByTestId('menu-incidents').click();
  await expect(page.getByRole('heading', { name: 'Safety Incidents' })).toBeVisible();
  expect(questions).toHaveLength(2);
  // Nothing is asked when nothing would be lost.
  await page.getByTestId('menu-venue-configuration').click();
  await page.getByTestId('menu-incidents').click();
  expect(questions).toHaveLength(2);
});

test('FR-SW-UI-022: public enrollment is on Customers & Venues, and asks before it changes', async ({ page }) => {
  let stored = true;
  const puts: unknown[] = [];
  await mockConsoleApis(page, createCloudFixture());
  await page.route('**/platform/public-enrollment', async (route) => {
    if (route.request().method() === 'PUT') {
      puts.push(route.request().postDataJSON());
      stored = route.request().postDataJSON().enabled;
    }
    await route.fulfill({ json: { publicEnrollment: stored } });
  });
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await page.getByTestId('menu-accounts').click();
  await expect(page.getByTestId('public-enrollment')).toBeChecked();
  await page.getByTestId('public-enrollment').click();
  await expect(page.getByTestId('public-enrollment-dialog')).toContainText('any Bandit venue');
  expect(puts).toEqual([]);
  await page.getByTestId('public-enrollment-confirm').click();
  await expect(page.getByTestId('public-enrollment')).not.toBeChecked();
  expect(puts).toEqual([{ enabled: false }]);
  await page.getByTestId('menu-venue-configuration').click();
  await expect(page.getByTestId('venue-configuration')).toBeVisible();
  await expect(page.getByTestId('public-enrollment')).toHaveCount(0);
});
