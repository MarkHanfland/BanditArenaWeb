import { expect, test } from '@playwright/test';
import { signInAsVenueAdmin } from '../helpers/auth';
import { openMenuItem } from '../helpers/menuNav';
import { DATA, forwardCloud, playerCall, resetData, staffCall } from './support';

/**
 * Reservations on real cloud data (SW-175). The grid, the booking rules and the lists all come from
 * the cloud application; the console only draws them.
 */
test.beforeEach(async () => { await resetData(); });

async function openDay(page, date: string) {
  await forwardCloud(page);
  await signInAsVenueAdmin(page);
  await openMenuItem(page, 'venue', 'menu-reservations');
  await expect(page.getByRole('heading', { name: 'Reservations' })).toBeVisible();
  await page.getByTestId('reservation-date').fill(date);
  await expect(page.getByTestId('reservation-grid')).toBeVisible();
}

// The venue opens at 09:00 Chicago time, so column 2 is 10:00 and column 4 is 11:00.
const cell = (device: string, column: number) => `slot-${device}-${column}`;
const openAt = (page, machine: string, time: string) => page.getByRole('button', { name: new RegExp(`^Open, ${machine} at ${time}`) });
async function choosePlayer(page, name: string) {
  await page.getByTestId('reservation-player').getByRole('textbox').fill(name.split(' ')[0]);
  await page.getByTestId('reservation-player').getByRole('button', { name: new RegExp(name) }).click();
}

test('the grid shows the booked Player on the right machine and time', async ({ page }) => {
  await openDay(page, '2099-09-02');
  await expect(page.getByTestId('reservation-timezone')).toContainText('America/Chicago');
  await expect(page.getByTestId(cell(DATA.full, 2))).toContainText('Adult');
  await expect(page.getByTestId(cell(DATA.full, 2))).toContainText('Booked');
  // The turnover window follows the booking, and the other machine is open at the same time.
  await expect(page.locator(`[data-testid^="reservation-buffer-${DATA.full}-"]`).first()).toBeVisible();
  await expect(openAt(page, DATA.full, '10:00')).toHaveCount(0);
  await expect(openAt(page, DATA.basic, '10:00')).toBeVisible();
});

test('booking an open time stores the reservation for that Player', async ({ page }) => {
  await openDay(page, '2099-09-03');
  await openAt(page, DATA.basic, '11:00').click();
  await choosePlayer(page, 'Adult Player');
  await page.getByTestId('reservation-book-confirm').click();
  await expect(page.getByTestId('reservations-message')).toContainText('Reservation booked');
  await expect(page.getByTestId(cell(DATA.basic, 4))).toContainText('Adult');

  const stored = await playerCall(DATA.adultPlayer, '/reservations');
  const mine = stored.body.reservations.filter((r) => r.resourceId === DATA.basic && r.startTime.startsWith('2099-09-03'));
  expect(mine).toHaveLength(1);
  expect(mine[0].status).toBe('booked');
});

test('a Player who is already booked at that time is refused, and nothing is stored', async ({ page }) => {
  // The adult is booked on the full treadmill at 10:00 on the 2nd. Another treadmill at that time is refused.
  await openDay(page, '2099-09-02');
  await openAt(page, DATA.basic, '10:00').click();
  await choosePlayer(page, 'Adult Player');
  await page.getByTestId('reservation-book-confirm').click();
  await expect(page.getByTestId('reservation-book-drawer')).toContainText('already has a reservation at this time');
  const stored = await playerCall(DATA.adultPlayer, '/reservations');
  expect(stored.body.reservations.filter((r) => r.resourceId === DATA.basic && r.startTime.startsWith('2099-09-02'))).toHaveLength(0);
});

test('only active Players can be booked from the grid', async ({ page }) => {
  await openDay(page, '2099-09-03');
  await openAt(page, DATA.basic, '11:00').click();
  const field = page.getByTestId('reservation-player');
  await field.getByRole('textbox').fill('Player');
  await expect(field.getByRole('button', { name: /Adult Player/ })).toBeVisible();
  await expect(field.getByRole('button', { name: /Pending Player/ })).toHaveCount(0);
  await expect(field.getByRole('button', { name: /Suspended Player/ })).toHaveCount(0);
  // The other tenant's Player is never listed.
  await expect(field.getByRole('button', { name: /Tenant B Player/ })).toHaveCount(0);
});

test('cancelling a booked time frees it for everyone', async ({ page }) => {
  await openDay(page, '2099-09-02');
  await page.getByTestId(cell(DATA.full, 2)).click();
  await expect(page.getByTestId('reservation-detail')).toContainText('Adult Player');
  await expect(page.getByTestId('reservation-detail-card')).toBeVisible();
  await page.getByTestId('reservation-cancel').click();
  await page.getByTestId('reservation-cancel-confirm-btn').click();
  await expect(page.getByTestId('reservations-message')).toContainText('Reservation cancelled');
  await expect(openAt(page, DATA.full, '10:00')).toBeVisible();

  const slot = await staffCall('/reservations');
  const cancelled = slot.body.reservations.find((r) => r.slotId === DATA.bookedSlot);
  expect(cancelled?.status).not.toBe('booked');
});

test('a machine is blocked for maintenance, the booking in that time is named, and the block is removed', async ({ page }) => {
  await openDay(page, '2099-09-02');
  await page.getByTestId('block-machine').click();
  const dialog = page.getByRole('dialog');
  const choose = async (label: string, option: RegExp) => {
    await dialog.getByRole('combobox', { name: label }).click();
    await page.getByRole('option', { name: option }).click();
  };
  await choose('Machine', new RegExp(`^${DATA.full}$`));
  await choose('From', /^10:00/);
  await choose('Until', /^11:00/);
  await dialog.getByLabel('Reason (optional)').fill('Belt swap');
  await dialog.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(page.getByTestId('block-covers')).toContainText('A booking is in that time');
  await dialog.getByRole('button', { name: 'Block anyway' }).click();
  await expect(page.getByTestId('reservations-message')).toContainText('is blocked from');

  const block = page.locator(`[data-testid^="reservation-block-${DATA.full}-"]`);
  await expect(block).toContainText('Belt swap');
  await block.click();
  await page.getByRole('button', { name: 'Remove block' }).click();
  await expect(block).toHaveCount(0);
});

test('time is added to a booking', async ({ page }) => {
  await openDay(page, '2099-09-02');
  await page.getByTestId(cell(DATA.full, 2)).click();
  await page.getByTestId('reservation-extend').getByRole('button', { name: '+30 min' }).click();
  await expect(page.getByTestId('reservations-message')).toContainText('until 11:00');
  const stored = (await staffCall('/reservations')).body.reservations.find((r) => r.slotId === DATA.bookedSlot);
  expect(stored.endTime).toBe('2099-09-02T16:00:00.000Z');
});
