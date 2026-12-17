import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { createCloudFixture, mockConsoleApis } from '../helpers/mockApis';

/**
 * FR-SW-UI-018 Reservations schedule: machine status beside each row, turnover buffers, spanning
 * bookings, a Current Time line, quick booking from an open half hour, and a pass check that only
 * sends a well-formed code.
 */
const HALF = 30 * 60 * 1000;

function scheduleFixture() {
  const fixture = createCloudFixture();
  fixture.availability = (grid) => {
    const open = Date.parse(grid.open);
    const at = (minutes: number) => new Date(open + minutes * 60 * 1000).toISOString();
    return {
      ...grid,
      close: at(240),
      turnoverMinutes: 10,
      machines: [
        { instanceId: 'instance-1', displayName: 'Tread 1', link: { linkUp: true, lastSeen: new Date().toISOString() }, blocks: [] },
        { instanceId: 'instance-2', displayName: 'Tread 2', link: { linkUp: false, lastSeen: null }, blocks: [] },
        {
          instanceId: 'instance-3',
          displayName: 'Tread 3',
          link: { linkUp: true, lastSeen: new Date().toISOString() },
          blocks: [{ type: 'maintenance', startTime: at(120), endTime: at(180), reason: 'Belt swap' }],
        },
      ],
      reservations: [
        {
          slotId: 'slot-playing', resourceId: 'instance-1', startTime: at(0), endTime: at(60), status: 'checked_in',
          userId: 'user-demo-001', sessionStatus: 'active', payment: { status: 'recorded', gross: 30, collectedNow: 30 },
        },
        { slotId: 'slot-stranded', resourceId: 'instance-2', startTime: at(90), endTime: at(150), status: 'booked', userId: 'user-demo-001' },
      ],
    };
  };
  return fixture;
}

test('the schedule shows machine status, buffers, spanning bookings, and the current time', async ({ page }) => {
  await mockConsoleApis(page, scheduleFixture());
  await signInAs(page, 'frontDesk');
  await page.getByTestId('menu-reservations').click();
  await expect(page.getByTestId('reservation-grid')).toBeVisible();

  await expect(page.getByTestId('reservation-legend')).toContainText('Turnover Window (Configured)');
  await expect(page.getByTestId('reservation-legend')).toContainText('Maintenance');
  await expect(page.getByTestId('reservation-legend')).toContainText('Booked');
  await expect(page.getByTestId('reservation-timezone')).toContainText('Turnover Window: 10 min (Configurable)');
  await expect(page.getByTestId('reservation-timezone')).toContainText('Venue time (UTC) [UTC]');
  await expect(page.getByTestId('reservation-now-line')).toBeVisible();
  await expect(page.getByTestId('reservation-machine-dot-instance-1')).toHaveAttribute('data-tone', 'online');
  await expect(page.getByTestId('reservation-machine-status-instance-2')).toHaveText('Offline — Link down. Remote stop unavailable.');

  // One block spans the hour, with the Player, the session state, and the payment.
  const playing = page.getByTestId('slot-instance-1-0');
  await expect(playing).toHaveAttribute('data-state', 'playing');
  await expect(page.getByTestId('slot-status-instance-1-0')).toHaveText('Playing');
  // The block has two lines, so the payment is in its tooltip.
  await expect(playing).toHaveAttribute('title', /Paid/);
  expect((await playing.boundingBox())!.width).toBeGreaterThan(140);
  // The turnover window sits immediately after the booking. Open begins when that window ends.
  await expect(page.getByTestId('reservation-buffer-instance-1-2')).toHaveAttribute('title', /^10 min buffer/);
  await expect(page.getByTestId('reservation-open-instance-1')).toContainText('Open');

  // An offline machine offers nothing today, and its coming booking is flagged to move.
  await expect(page.getByTestId('reservation-offline-instance-2')).toBeVisible();
  await expect(page.getByTestId('reservation-open-instance-2')).toHaveCount(0);
  await expect(page.getByTestId('reservation-reassign-slot-stranded')).toBeVisible();
  await page.getByTestId('reservation-reassign-slot-stranded').click();
  await expect(page.getByTestId('reservation-detail-reassign')).toContainText('Tread 2 cannot run this session');
  await page.getByRole('button', { name: 'Close' }).click();

  // Maintenance holds its time on an otherwise healthy machine.
  await expect(page.getByTestId('reservation-block-instance-3-4')).toContainText('Maintenance • Belt swap');
  await expect(page.getByTestId('reservation-open-instance-3')).toContainText('Open');
});

test('an open half hour opens the booking drawer for that machine and time', async ({ page }) => {
  await mockConsoleApis(page, scheduleFixture());
  const booked: Array<Record<string, string>> = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/reservations')) booked.push(request.postDataJSON());
  });
  await signInAs(page, 'frontDesk');
  await page.getByTestId('menu-reservations').click();
  await page.getByTestId('reservation-open-instance-1').click();
  await expect(page.getByTestId('reservation-book-drawer')).toBeVisible();
  await expect(page.getByTestId('reservation-book-summary')).toContainText('Tread 1 at');
  await page.getByRole('combobox', { name: 'Length' }).click();
  await page.getByRole('option', { name: '1 hr' }).click();
  await page.getByLabel('Player', { exact: true }).fill('Alex');
  await page.getByTestId('reservation-player').getByRole('button', { name: /Alex Runner/ }).click();
  await page.getByTestId('reservation-book-confirm').click();
  await expect(page.getByTestId('reservations-message')).toContainText('Reservation booked');
  expect(booked).toHaveLength(1);
  expect(booked[0].resourceId).toBe('instance-1');
  expect(Date.parse(booked[0].endTime) - Date.parse(booked[0].startTime)).toBe(2 * HALF);
});

test('Check In waits for a well-formed pass code, and the day steps without the calendar', async ({ page }) => {
  await mockConsoleApis(page, scheduleFixture());
  await signInAs(page, 'frontDesk');
  await page.getByTestId('menu-reservations').click();
  await expect(page.getByTestId('reservation-grid')).toBeVisible();

  await expect(page.getByTestId('check-in-submit')).toBeDisabled();
  await page.getByTestId('check-in-code').fill('12345');
  await expect(page.getByTestId('check-in-submit')).toBeDisabled();
  await page.getByTestId('check-in-code').fill(`bandit-pass:${'Q'.repeat(43)}`);
  await expect(page.getByTestId('check-in-submit')).toBeEnabled();

  const date = page.getByTestId('reservation-date');
  const today = await date.inputValue();
  await expect(page.getByTestId('reservation-today')).toBeDisabled();
  await page.getByTestId('reservation-next').click();
  await expect(date).not.toHaveValue(today);
  await expect(page.getByTestId('reservation-now-line')).toHaveCount(0);
  await page.getByTestId('reservation-previous').click();
  await expect(date).toHaveValue(today);
  await page.getByTestId('reservation-next').click();
  await page.getByTestId('reservation-today').click();
  await expect(date).toHaveValue(today);
  await expect(page.getByTestId('reservation-now-line')).toBeVisible();
});

test.describe('Starting a checked-in Player (FR-SW-UI-022)', () => {
  const answered = async (page, commandAnswer: Record<string, unknown>) => {
    const fixture = scheduleFixture() as any;
    const inner = fixture.availability;
    // Checked in, with no session running yet.
    fixture.availability = (grid) => {
      const day = inner(grid);
      day.reservations = day.reservations.map((row) => (row.slotId === 'slot-playing'
        ? { ...row, sessionStatus: undefined, endTime: new Date(Date.now() + HALF).toISOString() } : row));
      return day;
    };
    fixture.commandAnswer = commandAnswer;
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'frontDesk');
    await page.getByTestId('menu-reservations').click();
    await page.getByTestId('slot-instance-1-0').click();
    await page.getByTestId('reservation-run').click();
    return fixture;
  };

  test('the desk sees that the machine started', async ({ page }) => {
    const fixture = await answered(page, { status: 'applied' });
    await expect(page.getByTestId('reservations-message')).toContainText('Session started for Alex Runner on Tread 1');
    expect(fixture.machineCommands.at(-1)).toMatchObject({ type: 'session-start', instanceId: 'instance-1' });
  });

  test('the desk sees why the machine refused', async ({ page }) => {
    await answered(page, { status: 'refused', detail: 'Step onto the tread first' });
    await expect(page.getByTestId('reservations-message')).toContainText('Tread 1 did not start: Step onto the tread first');
  });
});

test('a venue run by another booking system links to it', async ({ page }) => {
  const fixture = scheduleFixture() as any;
  for (const venue of fixture.venues) Object.assign(venue, { schedulingMode: 'external', externalUrl: 'https://bookings.example.com/arena' });
  await mockConsoleApis(page, fixture);
  await signInAs(page, 'frontDesk');
  await page.getByTestId('menu-reservations').click();
  await expect(page.getByTestId('reservations-external')).toContainText('Another system makes the bookings');
  await expect(page.getByRole('link', { name: 'Open booking system' })).toHaveAttribute('href', 'https://bookings.example.com/arena');
});
