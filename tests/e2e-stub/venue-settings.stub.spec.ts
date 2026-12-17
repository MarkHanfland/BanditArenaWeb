import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { DATA, forwardCloud, resetData, staffCall } from './support';

/**
 * Venue Settings on the real cloud code (FR-SW-CFG-009, FR-SW-UI-022, FR-SW-SVC-034). What the page saves
 * is checked in the cloud, and what it cancels is checked in the bookings.
 */
test.beforeEach(async () => { await resetData(); });

const VENUE = `/venues/${DATA.chicago}`;
const stored = async () => (await staffCall(VENUE)).body.venue;
const booking = async () => (await staffCall('/reservations')).body.reservations.find((row) => row.slotId === DATA.bookedSlot);
const tab = (page, id: string) => page.getByTestId(`settings-tab-${id}`);
const save = (page) => page.getByTestId('venue-configuration-save');

async function openSettings(page, role: 'venueAdmin' | 'accountOwner' | 'cloudAdmin' = 'venueAdmin') {
  const groups = { venueAdmin: 'bandit-venue-admin', accountOwner: 'bandit-account-owner', cloudAdmin: 'bandit-cloud-admin' };
  if (role === 'venueAdmin') {
    const bound = await staffCall('/role-bindings', { principal: 'sub-bandit-venue-admin', role: 'venue-admin', scopeType: 'site', scopeId: DATA.chicago }, 'POST');
    expect(bound.status, JSON.stringify(bound.body)).toBeLessThan(300);
  }
  await forwardCloud(page, DATA.chicago, [groups[role]]);
  await signInAs(page, role, { cloudConsole: true });
  // Sign-in opens the role's landing page first.
  await expect(page.getByTestId('menu-venue-configuration')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByTestId('menu-venue-configuration').click();
  await expect(page.getByTestId('venue-configuration')).toBeVisible();
}

async function changeType(page, type: string) {
  await tab(page, 'type').click();
  await page.getByTestId(`venue-type-${type}`).click();
  await page.getByTestId('venue-type-change').click();
  await expect(page.getByTestId('type-change-bookings')).toBeVisible();
}

test('FR-SW-CFG-009: a type change shows the bookings, cancels them only after a yes, and moves the menu at once', async ({ page }) => {
  await openSettings(page);
  await changeType(page, 'theme_park');
  await expect(page.getByTestId('type-change-bookings')).toContainText(/upcoming bookings? will be cancelled/);
  expect(await page.getByTestId('affected-bookings').locator('li').count()).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Keep Booking' }).click();
  expect((await stored()).policyProfile).toBe('booking');
  expect((await booking()).status).toBe('booked');

  await page.getByTestId('venue-type-change').click();
  await page.getByTestId('type-change-confirm').click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('This venue is now Theme Park');
  await expect(page.getByTestId('venue-configuration-message')).toContainText('cancelled and refunded');
  expect((await stored()).policyProfile).toBe('theme_park');
  expect((await booking())?.status).not.toBe('booked');
  // The person stays on this page, and the menu and the sections follow the new type.
  await expect(page.getByTestId('menu-reservations')).toHaveCount(0);
  await expect(page.getByTestId('menu-venue')).toContainText('Live Queue');
  await expect(tab(page, 'ride')).toBeVisible();
  await expect(tab(page, 'booking')).toHaveCount(0);

  // And back: the venue takes bookings again.
  await changeType(page, 'booking');
  await expect(page.getByTestId('type-change-bookings')).toContainText('No upcoming booking is affected');
  await page.getByTestId('type-change-confirm').click();
  await expect(page.getByTestId('menu-reservations')).toBeVisible();
  const slot = await staffCall('/reservations/slots', { resourceId: DATA.full, startTime: '2099-09-10T16:00:00.000Z', endTime: '2099-09-10T16:30:00.000Z' }, 'POST');
  expect([200, 201]).toContain(slot.status);
  const made = await staffCall('/reservations', { slotId: slot.body.reservation.slotId, userId: DATA.adultUser }, 'POST');
  expect(made.status, JSON.stringify(made.body)).toBe(201);
});

test('FR-SW-CFG-009: Training and Booking swap without a Home choice, which only Bandit sets', async ({ page }) => {
  await openSettings(page);
  await expect(page.getByTestId('venue-type-home')).toHaveCount(0);
  await changeType(page, 'training');
  await page.getByTestId('type-change-confirm').click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('now Training');
  await expect(page.getByTestId('menu-cohorts')).toBeVisible();
  await expect(page.getByTestId('menu-reservations')).toHaveCount(0);
  await tab(page, 'booking').click();
  await expect(page.getByTestId('venue-configuration-turnover')).toBeVisible();
  await expect(page.getByTestId('venue-configuration-price')).toHaveCount(0);
});

test('FR-SW-UI-022: an Account Owner saves one section, and only that section is sent', async ({ page }) => {
  await openSettings(page, 'accountOwner');
  await tab(page, 'booking').click();
  await page.getByTestId('venue-configuration-price').fill('32.50');
  await page.getByTestId('venue-configuration-turnover').fill('31');
  await expect(save(page)).toBeDisabled();
  await page.getByTestId('venue-configuration-turnover').fill('10');
  const [request] = await Promise.all([
    page.waitForRequest((item) => item.method() === 'PATCH' && item.url().endsWith(VENUE)),
    save(page).click(),
  ]);
  await expect(page.getByTestId('venue-configuration-message')).toContainText('Booking and prices saved');
  expect(request.postDataJSON()).toEqual({ turnoverMinutes: 10, sessionPrice: 32.5 });
  const after = await stored();
  expect(after).toMatchObject({ sessionPrice: 32.5, turnoverMinutes: 10 });
});

test('FR-SW-SVC-045: the ride length is set in seconds, and the ride and its length reach the queue', async ({ page }) => {
  // The dataset's title is not made for Theme Park yet.
  const media = await staffCall(`/media/${DATA.trail}`, { supportedProfiles: ['booking', 'theme_park'], themeParkSeconds: 200 }, 'PATCH');
  expect(media.status, JSON.stringify(media.body)).toBe(200);
  const lib = await staffCall(`${VENUE}/media-library/${DATA.trail}`, { enabled: true }, 'PATCH');
  expect(lib.status, JSON.stringify(lib.body)).toBe(200);
  expect((await staffCall(VENUE, { policyProfile: 'theme_park', force: 'cancel' }, 'PATCH')).status).toBe(200);

  await openSettings(page);
  await tab(page, 'ride').click();
  await expect(page.getByTestId('venue-configuration-ride')).toHaveText('No ride chosen yet');
  await page.getByRole('button', { name: 'Choose the ride in Experience Library' }).click();
  await page.getByTestId(`set-ride-${DATA.trail}`).click();
  await expect(page.getByTestId(`set-ride-${DATA.trail}`)).toHaveText('Ride at this venue');
  const queue = async () => (await staffCall(`${VENUE}/dispatch-queue`)).body.queue;
  expect(await queue()).toMatchObject({ rideMediaId: DATA.trail, targetCycleSeconds: 200, targetTurnoverSeconds: 60 });

  await page.getByTestId('menu-venue-configuration').click();
  await tab(page, 'ride').click();
  await expect(page.getByTestId('venue-configuration-cycle')).toHaveAttribute('placeholder', '200');
  await page.getByTestId('venue-configuration-cycle').fill('8');
  await expect(save(page)).toBeDisabled();
  await page.getByTestId('venue-configuration-cycle').fill('315');
  await expect(page.getByTestId('venue-configuration')).toContainText('5:15 min');
  await save(page).click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('Ride and queue saved');
  expect((await queue()).targetCycleSeconds).toBe(315);
  await page.getByTestId('menu-venue').click();
  await expect(page.getByTestId('lq-stat-media')).toContainText('Ride: 5:15');
});

test('FR-SW-CFG-009: one machine of a Booking venue runs as a ride, after its bookings are cancelled', async ({ page }) => {
  await openSettings(page);
  await expect(tab(page, 'ride')).toHaveCount(0);
  await page.getByTestId('menu-venue-machines').click();
  await page.getByTestId(`venue-machine-edit-${DATA.full}`).click();
  await page.getByRole('combobox', { name: 'How this machine runs' }).click();
  await page.getByRole('option', { name: 'Theme Park ride' }).click();
  await page.getByTestId('venue-machine-save').click();
  await expect(page.getByTestId('machine-bookings-dialog')).toContainText('full refund');
  expect((await booking()).status).toBe('booked');
  await page.getByTestId('machine-bookings-confirm').click();
  await expect(page.getByTestId(`venue-machine-ride-${DATA.full}`)).toBeVisible();
  expect((await booking())?.status).not.toBe('booked');
  const venue = await stored();
  expect(venue.policyProfile).toBe('booking');
  expect(venue.machines.find((item) => item.instanceId === DATA.full).policyProfile).toBe('theme_park');
  // The menu gains the queue, and the settings gain the ride.
  await expect(page.getByTestId('menu-live-queue')).toBeVisible();
  await page.getByTestId('menu-live-queue').click();
  await expect(page.getByTestId('live-queue-fleet')).toBeVisible();
  await page.getByTestId('menu-venue-configuration').click();
  await expect(tab(page, 'ride')).toBeVisible();
});

test('FR-SW-SVC-034: an Account Owner hands the schedule to another system, and creates a calendar link', async ({ page }) => {
  const client = await staffCall('/integration-clients', { name: 'Front Gate Booking', siteIds: [DATA.chicago], scopes: ['reservations:read', 'reservations:write'] }, 'POST');
  expect(client.status, JSON.stringify(client.body)).toBe(201);
  await openSettings(page, 'accountOwner');
  await tab(page, 'schedule').click();
  await page.getByRole('combobox', { name: 'Bookings are made in' }).click();
  await page.getByRole('option', { name: 'Another booking system' }).click();
  await page.getByRole('combobox', { name: 'Connected system' }).click();
  await page.getByRole('option', { name: 'Front Gate Booking' }).click();
  await page.getByTestId('schedule-save').click();
  await expect(page.getByTestId('schedule-bookings-dialog')).toBeVisible();
  expect((await stored()).schedulingMode).not.toBe('external');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('schedule-export-bookings').click()]);
  expect(download.suggestedFilename()).toBe('upcoming-bookings.csv');
  await expect(page.getByTestId('venue-configuration-message')).toContainText('The other system makes the bookings');
  expect((await stored()).schedulingMode).toBe('external');
  expect((await booking()).status).toBe('booked');

  await page.getByTestId('calendar-link-create').click();
  const url = new URL(await page.getByTestId('calendar-link-url').inputValue());
  const feed = await fetch(`http://127.0.0.1:3912${url.pathname}${url.search}`);
  expect(feed.status).toBe(200);
  expect(await feed.text()).toContain('BEGIN:VCALENDAR');
  expect(JSON.stringify(await stored())).not.toContain('icalTokenHash');
});

test('FR-SW-UI-019: on a phone every section fits, and a day can be closed', async ({ page }) => {
  await openSettings(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of ['type', 'hours', 'booking', 'cancellations', 'schedule', 'safety']) {
    await tab(page, id).click();
    expect(await page.evaluate(() => [...document.querySelectorAll('[data-testid="venue-configuration"] input:not([aria-hidden])')]
      .every((el) => el.getBoundingClientRect().right <= window.innerWidth)), id).toBe(true);
  }
  await tab(page, 'hours').click();
  await page.getByTestId('hours-closed-friday').check();
  await page.getByRole('combobox', { name: 'Saturday closes' }).click();
  await page.getByRole('option', { name: '2:00 AM', exact: true }).click();
  await expect(page.getByTestId('hours-next-day-saturday')).toContainText('2:00 AM the next day');
  await save(page).click();
  await expect(page.getByTestId('venue-configuration-message')).toContainText('Hours saved');
  const { weekly } = (await stored()).openingHours;
  expect(weekly.friday).toEqual({ closed: true });
  expect(weekly.saturday.close).toBe('02:00');
});
