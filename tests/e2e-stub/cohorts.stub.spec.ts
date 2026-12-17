import { expect, test } from '@playwright/test';
import { signInAs, signInAsCloudAdmin } from '../helpers/auth';
import { openMenuItem } from '../helpers/menuNav';
import { DATA, forwardCloud, grantVenueRole, resetData, staffCall } from './support';

/** FR-SW-SVC-035 on real cloud data: a cohort is made, filled, and booked as a class. */
test.beforeEach(async () => {
  await resetData();
  const changed = await staffCall(`/venues/${DATA.chicago}`, { policyProfile: 'training', force: 'cancel' }, 'PATCH');
  expect(changed.status, JSON.stringify(changed.body)).toBe(200);
});

test('a new cohort gets its trainees and a class in venue time', async ({ page }) => {
  await forwardCloud(page);
  await signInAsCloudAdmin(page);
  await openMenuItem(page, 'venue', 'menu-cohorts');
  await page.getByTestId('training-new-cohort').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByTestId('training-new-cohort-name').fill('Bravo');
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(dialog.getByTestId('cohort-note')).toContainText('Choose its trainees');

  await dialog.getByRole('checkbox', { name: 'Adult Player', exact: true }).check();
  await dialog.getByRole('button', { name: 'Save roster' }).click();
  await expect(dialog.getByTestId('cohort-note')).toContainText('Roster saved');

  await dialog.getByLabel('First day').fill('2099-09-09');
  await dialog.getByLabel('Start (venue time)').fill('10:00');
  await dialog.getByRole('button', { name: 'Book class' }).click();
  await expect(dialog.getByTestId('cohort-booking-result')).toContainText('Booked 1 seat.');
  const stored = (await staffCall('/reservations')).body.reservations.filter((r) => r.startTime === '2099-09-09T15:00:00.000Z');
  expect(stored).toHaveLength(1); // 10:00 in Chicago
  expect(stored[0].userId).toBe(DATA.adultUser);
});

test('the Front Desk opens the Training Dashboard and is not offered the roster', async ({ page }) => {
  await grantVenueRole('front-desk');
  await forwardCloud(page, DATA.chicago, ['bandit-front-desk']);
  await signInAs(page, 'frontDesk');
  await openMenuItem(page, 'venue', 'menu-cohorts');
  await expect(page.getByTestId('training-stop-all')).toBeVisible();
  await expect(page.getByText('Requires')).toHaveCount(0);
  await expect(page.getByTestId('training-new-cohort')).toHaveCount(0);
});
