import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { openMenuItem } from '../helpers/menuNav';
import { DATA, STUB, forwardCloud, machineOnline, playerCall, resetData, staffCall } from './support';

/**
 * The Front Desk journey on real cloud data (FR-SW-UI-018, SW-160): the agent signs in, opens
 * Reservations, sees each Player's status on the day's grid, checks a Player in from the pass, and
 * adds a walk-in. Each action is checked from what the cloud stored.
 */
test.beforeEach(async () => { await resetData(); });

async function openAsFrontDesk(page) {
  await forwardCloud(page);
  await signInAs(page, 'frontDesk');
  await expect(page.getByRole('heading', { name: 'Venue Dashboard' })).toBeVisible(); // the landing page
  await openMenuItem(page, 'venue', 'menu-reservations');
  await expect(page.getByRole('heading', { name: 'Reservations' })).toBeVisible();
}
async function openDay(page, date: string) {
  await openAsFrontDesk(page);
  await page.getByTestId('reservation-date').fill(date);
  await expect(page.getByTestId('reservation-grid')).toBeVisible();
}
const status = (device: string, column: number) => `slot-status-${device}-${column}`;

test('FR-SW-UI-018: a Front Desk Agent reaches Reservations in one step and sees no device controls', async ({ page }) => {
  await openAsFrontDesk(page);
  await expect(page.getByTestId('menu-reservations')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByTestId('safety-control')).toHaveCount(0);
  await expect(page.getByTestId('device-status-band')).toHaveCount(0);
  await expect(page.getByTestId('check-in-panel')).toBeVisible();
  await expect(page.getByTestId('walk-in-open')).toBeVisible();
});

test('FR-SW-UI-018: each Player on the grid shows booked, checked in, or no-show', async ({ page }) => {
  await openDay(page, '2099-09-02');
  await expect(page.getByTestId(status(DATA.full, 2))).toHaveText('Booked');
  await page.getByTestId('reservation-date').fill('2099-09-03');
  await expect(page.getByTestId(status(DATA.full, 2))).toHaveText('Checked in');
  await page.getByTestId('reservation-date').fill('2099-09-04');
  await expect(page.getByTestId(status(DATA.full, 2))).toContainText('No-show: Adult Player');
  await expect(page.locator(`[data-testid^="reservation-open-${DATA.full}"]`).first()).toBeVisible(); // the machine is free again
});

/** The venue's own day, and its free machine times still to come. Late in the evening there are none. */
async function openToday() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const grid: any = await (await fetch(`${STUB}/api/venues/${DATA.chicago}/availability?date=${today}`)).json();
  return (grid.slots || []).filter((slot) => slot.state === 'free' && Date.parse(slot.startTime) > Date.now() + 5 * 60 * 1000);
}

test('FR-SW-UI-018: a pass shown before the day of the booking is refused with that reason', async ({ page }) => {
  const pass = await playerCall(DATA.adultPlayer, `/players/me/session-pass?reservationId=${DATA.bookedSlot}`);
  expect(pass.status, JSON.stringify(pass.body)).toBe(200);
  await openDay(page, '2099-09-02');
  await page.getByTestId('check-in-code').fill(pass.body.payload);
  await page.getByTestId('check-in-submit').click();
  await expect(page.getByTestId('check-in-result')).toContainText('check-in opens on the day of the booking');
  await expect(page.getByTestId(status(DATA.full, 2))).toHaveText('Booked');
});

test('FR-SW-UI-018: scanning a Player\'s pass checks them in and says what is still missing', async ({ page }) => {
  const [slot] = (await openToday()).filter((row) => (row.freeResourceIds || [row.resourceId]).includes(DATA.full));
  test.skip(!slot, 'no open half hour is left today in the venue\'s time');
  const booked = await staffCall('/reservations', {
    userId: DATA.adultUser, resourceId: DATA.full, startTime: slot.startTime, endTime: slot.endTime, venueId: DATA.chicago,
  }, 'POST');
  expect(booked.status, JSON.stringify(booked.body)).toBeLessThan(300);
  const { slotId } = booked.body.reservation;
  const pass = await playerCall(DATA.adultPlayer, `/players/me/session-pass?reservationId=${slotId}`);
  expect(pass.status, JSON.stringify(pass.body)).toBe(200);

  await openAsFrontDesk(page);
  await page.getByTestId('check-in-code').fill(pass.body.payload);
  await page.getByTestId('check-in-submit').click();
  const result = page.getByTestId('check-in-result');
  await expect(result).toContainText('Adult Player');
  await expect(result).toContainText(/waiver/i); // the dataset's adult has not signed the current one
  const stored = (await staffCall('/reservations')).body.reservations.find((r) => r.slotId === slotId);
  expect(stored.status).toBe('checked_in');

  // The same pass works once.
  await page.getByTestId('check-in-code').fill(pass.body.payload);
  await page.getByTestId('check-in-submit').click();
  await expect(page.getByTestId('check-in-result')).toContainText('already used');
});

test('FR-SW-UI-018: a code the cloud does not know is refused with a reason and changes nothing', async ({ page }) => {
  await openDay(page, '2099-09-02');
  await page.getByTestId('check-in-code').fill('not-a-real-pass');
  await expect(page.getByTestId('check-in-submit')).toBeDisabled(); // not shaped like a pass, so never sent
  await page.getByTestId('check-in-code').fill(`bandit-pass:${'A'.repeat(43)}`);
  await page.getByTestId('check-in-submit').click();
  await expect(page.getByTestId('check-in-result')).toContainText('not recognized');
  await expect(page.getByTestId(status(DATA.full, 2))).toHaveText('Booked');
});

test('FR-SW-UI-018: a walk-in is booked on the next open half hour today', async ({ page }) => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const comingUp = (await openToday()).length > 0;
  test.skip(!comingUp, 'no open half hour is left today in the venue\'s time');

  await machineOnline(DATA.full);
  await openAsFrontDesk(page);
  await page.getByTestId('walk-in-open').click();
  await page.getByTestId('walk-in-player').getByRole('textbox').fill('Adult');
  await page.getByTestId('walk-in-player').getByRole('button', { name: /Adult Player/ }).click();
  await page.getByTestId('walk-in-confirm').click();
  await expect(page.getByTestId('reservations-message')).toContainText('Walk-in booked on');

  const mine = (await playerCall(DATA.adultPlayer, '/reservations')).body.reservations
    .filter((r) => r.source !== 'player_portal' && Date.parse(r.startTime) > Date.now() - 60 * 1000 && r.startTime.startsWith(today.slice(0, 4)) && r.slotId !== DATA.bookedSlot);
  expect(mine.length, 'the walk-in is stored for the Player').toBeGreaterThan(0);
  expect(mine[0].status).toBe('checked_in'); // the Player is at the desk
});

test('FR-SW-UI-018: a walk-in is refused with the reason while every machine is offline', async ({ page }) => {
  test.skip(!(await openToday()).length, 'no open half hour is left today in the venue\'s time');
  await openAsFrontDesk(page);
  await page.getByTestId('walk-in-open').click();
  await page.getByTestId('walk-in-player').getByRole('textbox').fill('Adult');
  await page.getByTestId('walk-in-player').getByRole('button', { name: /Adult Player/ }).click();
  await page.getByTestId('walk-in-confirm').click();
  await expect(page.getByTestId('reservations-message')).toContainText('Every machine is offline');
});
