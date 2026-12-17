import { expect, test } from '@playwright/test';
import { signInAsVenueAdmin } from '../helpers/auth';
import { createCloudFixture, mockConsoleApis } from '../helpers/mockApis';
import { openMenuItem } from '../helpers/menuNav';

test('an ineligible Player is refused before the device session starts', async ({ page }) => {
  const fixture = createCloudFixture();
  fixture.users.push({
    userId: 'user-short',
    name: 'Short Player',
    email: 'short.player@example.com',
    enrollmentState: 'active',
    ageAttested: true,
    dateOfBirth: '1990-01-01',
    safetyProfile: { heightCm: 120, weightKg: 50, strideCm: 50 },
  });
  fixture.reservations.push({ ...fixture.reservations[0], slotId: 'slot-short', userId: 'user-short' });
  let starts = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/session/start')) starts += 1;
  });
  await mockConsoleApis(page, fixture);
  // The default mock machine is the lab simulator, which plays test media and has no rider to check.
  await page.route('**/config', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ composed: true, profile: 'arena' }),
  }));
  await signInAsVenueAdmin(page);
  await openMenuItem(page, 'venue', 'menu-users');
  await page.getByTestId('start-session-user-short').click();
  await expect(page.getByTestId('enrollment-message')).toContainText('Height is outside this model');
  expect(starts).toBe(0);
});
