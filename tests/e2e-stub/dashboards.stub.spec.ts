import { expect, test, type Page } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { forwardCloud, resetData, staffCall } from './support';

// FR-SW-UI-018 and FR-SW-UI-022 on the real cloud code: one Venue Simulator run for each dashboard,
// stopped in the middle of its sessions, and staff work the dashboard from there.
const SHOTS = process.env.DASHBOARD_SHOTS;

/** Start a live run on its own new venue, and move it to a moment in its script. */
async function simulate(page: Page, presetId: string, venueId: string, toSec: number) {
  await resetData();
  // The venue is open all day, so a booking made late in the evening is still for today.
  const made = await staffCall('/venue-simulator/runs', {
    presetId, venueId, executionMode: 'live', clockMode: 'realtime', speed: 1, config: { target: { openAllDay: true } },
  }, 'POST');
  expect(made.status, JSON.stringify(made.body.error || '')).toBe(201);
  const { runId } = made.body.run;
  const jumped = await staffCall(`/venue-simulator/runs/${runId}/control`, { action: 'jump', toSec }, 'POST');
  expect(jumped.status, JSON.stringify(jumped.body.error || '')).toBe(200);
  await staffCall(`/venue-simulator/runs/${runId}/tick`, {}, 'POST');
  await staffCall(`/venue-simulator/runs/${runId}/control`, { action: 'pause' }, 'POST');
  await forwardCloud(page, venueId);
  await signInAs(page, 'venueAdmin', { cloudConsole: true });
  return runId;
}

test('CFG-011: a simulated machine and its sessions carry the Simulated label', async ({ page }) => {
  const venueId = 'venue-dash-simulated';
  await simulate(page, 'booking.multi-machine', venueId, 600);
  const [machine] = await machines(venueId);
  expect(machine.simulated).toBe(true);
  await expect(page.getByTestId(`venue-simulated-${machine.instanceId}`)).toHaveText('Simulated');
});

const machines = async (venueId: string) => (await staffCall(`/venues/${venueId}`)).body.venue.machines as Array<Record<string, any>>;
/** A tablet shows the whole page width, with nothing to scroll sideways to. Pictures are kept on request. */
const shot = async (page: Page, name: string) => {
  await page.mouse.move(0, 0); // close any tooltip
  if (!SHOTS) {
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(820);
    await page.setViewportSize({ width: 1280, height: 720 });
    return;
  }
  await page.waitForTimeout(600); // colour fades
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(820);
  await page.screenshot({ path: `${SHOTS}/${name}-tablet.png`, fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
};

test('booking: stop, release, and stop all on the Venue Dashboard', async ({ page }) => {
  const venueId = 'sim-dash-booking';
  await simulate(page, 'booking.happy-path', venueId, 60);
  await page.getByTestId('menu-venue').click();
  const [first] = (await machines(venueId)).filter((machine) => machine.sessionActive);
  const id = first.instanceId;
  await expect(page.getByTestId(`venue-activity-${id}`)).toContainText('OPERATING');
  await expect(page.getByTestId('venue-stop-all')).toBeEnabled();
  await expect(page.getByTestId('venue-arrivals')).not.toContainText('Sim Player 1'); // already playing
  await shot(page, 'booking-running');

  await page.getByTestId(`venue-safety-stop-${id}`).click();
  await page.getByTestId('safety-stop-confirm').click();
  await expect(page.getByTestId('venue-command-note')).toContainText(`${first.displayName} is stopped.`);
  await expect(page.getByTestId(`venue-activity-${id}`)).toContainText('SAFETY_STOP');
  await expect(page.getByTestId('venue-alert-safety_stop')).toBeVisible();
  await shot(page, 'booking-stopped');
  await page.getByTestId(`venue-safety-start-${id}`).click();
  await page.getByTestId('safety-start-confirm').click();
  await expect(page.getByTestId('venue-command-note')).toContainText(`The stop on ${first.displayName} is released.`);
  await expect(page.getByTestId(`venue-activity-${id}`)).toContainText('OPERATING');

  await page.getByTestId('venue-stop-all').click();
  await page.getByTestId('safety-stop-confirm').click();
  await expect(page.getByTestId('venue-command-note').filter({ hasText: /machines? stopped\./ })).toBeVisible();
  expect((await machines(venueId)).filter((machine) => machine.treadmillState === 'OPERATING')).toEqual([]);
});

test('booking: a checked-in Player starts from the card, and the session is ended', async ({ page }) => {
  const venueId = 'sim-dash-start';
  await simulate(page, 'booking.happy-path', venueId, 30);
  await page.getByTestId('menu-venue').click();
  const start = page.locator('[data-testid^="venue-start-session-"]').first();
  await expect(start).toBeVisible();
  const id = (await start.getAttribute('data-testid'))!.replace('venue-start-session-', '');
  await shot(page, 'booking-ready');
  await start.click();
  await expect(page.getByTestId('venue-command-note')).toContainText('Session started for');
  await expect(page.getByTestId(`venue-activity-${id}`)).toContainText('OPERATING');
  await page.getByTestId(`venue-open-machine-${id}`).click();
  await expect(page.getByTestId('machine-safety-stop')).toBeVisible();
  await expect(page.getByTestId('machine-media-title')).toHaveText('Simulator Title');
  await expect(page.getByTestId('machine-player-secondary')).not.toHaveText('Not reported');
  await shot(page, 'booking-detail');
  // The simulated venue holds one title, so the dialog has nothing to switch to and says so.
  await page.getByRole('button', { name: 'Switch Title' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('machine-end-session').click();
  await page.getByTestId('machine-end-cycle-confirm').click();
  await expect(page.getByTestId('machine-command-note')).toContainText('has ended');
  await expect(page.getByTestId('machine-state-badge')).toContainText('USER_STANDBY');
  await page.getByTestId('machine-detail-back').click();
  await expect(page.getByTestId('venue-stat-book')).toContainText('1 Completed');
  await expect(page.getByTestId('venue-arrivals')).not.toContainText('Sim Player 1'); // already played
  await shot(page, 'booking-completed');
});

test('theme park: add, call, dispatch, stop, and stop all on Live Queue', async ({ page }) => {
  const venueId = 'sim-dash-park';
  await simulate(page, 'theme_park.queue-dispatch', venueId, 70);
  await page.getByTestId('menu-venue').click();
  await expect(page.getByTestId('live-queue-fleet')).toBeVisible();
  await shot(page, 'park-opening');
  const queue = async () => (await staffCall(`/venues/${venueId}/dispatch-queue`)).body.queue;
  await page.getByTestId('live-queue-add').click();
  await page.getByTestId('live-queue-party-save').click();
  await expect(page.getByTestId('live-queue-note')).toBeVisible();

  const call = page.locator('[data-testid^="lq-call-group-"]:enabled').first();
  await call.click();
  const dispatch = page.locator('[data-testid^="lq-dispatch-group-"]').first();
  await expect(dispatch).toBeEnabled();
  await shot(page, 'park-boarding');
  await dispatch.click();
  await expect(page.getByTestId('live-queue-note')).toContainText('Dispatched');

  const riding = (await queue()).machines.find((machine) => machine.dispatchState === 'in_cycle');
  expect(riding.startStatus ?? 'started').toBe('started');
  await page.getByTestId(`lq-machine-${riding.instanceId}`).click();
  await page.getByTestId('machine-safety-stop').click();
  await page.getByTestId('safety-stop-confirm').click();
  await expect(page.getByTestId('machine-command-note')).toContainText('is stopped.');
  await page.getByTestId('machine-detail-back').click();
  await expect(page.getByTestId(`lq-machine-${riding.instanceId}`)).toContainText('Safety Stop');
  await shot(page, 'park-stopped');

  await page.getByTestId('live-queue-stop-all').click();
  await page.getByTestId('safety-stop-confirm').click();
  await expect(page.getByTestId('live-queue-command-note').filter({ hasText: /machines? stopped\./ })).toBeVisible();
  for (const machine of (await queue()).machines) expect(machine.treadmillState).not.toBe('OPERATING');
});

test('training: start, pause, resume, stop, and release a trainee', async ({ page }) => {
  const venueId = 'sim-dash-class';
  await simulate(page, 'training.cohort-run', venueId, 30);
  await page.getByTestId('menu-cohorts').click();
  const start = page.getByRole('button', { name: 'Start Run' }).first();
  await expect(start).toBeVisible();
  const user = (await start.getAttribute('data-testid'))!.replace('cr-action-', '');
  const row = page.getByTestId(`cr-trainee-${user}`);
  const trainees = await page.locator('[data-testid^="cr-trainee-"]').count();
  await expect(page.getByTestId('cr-stat-checked')).toContainText(new RegExp(`Checked In\\s*${trainees}$`));
  await shot(page, 'training-ready');
  await start.click();
  await expect(row).toContainText('In Run');
  await page.getByTestId(`cr-pause-${user}`).click();
  await expect(row).toContainText('Paused');
  await shot(page, 'training-paused');
  await page.getByTestId(`cr-action-${user}`).click();
  await expect(row).toContainText('In Run');
  await page.getByTestId(`cr-action-${user}`).click();
  await page.getByTestId('safety-stop-confirm').click();
  await expect(row).toContainText('Safety Stop');
  await page.getByTestId(`cr-action-${user}`).click();
  await page.getByTestId('training-release-confirm').click();
  await expect(row).toContainText('In Run');
  await page.getByTestId('menu-venue').click();
  await expect(page.locator('[data-testid^="venue-pause-"]').first()).toBeVisible();
  await shot(page, 'training-venue');
});

test('home: launch, stop, and release from My Home Treadmill', async ({ page }) => {
  const venueId = 'sim-dash-home';
  await simulate(page, 'home.household', venueId, 10);
  await page.getByTestId('menu-venue').click();
  await expect(page.getByTestId('home-readiness')).toContainText('Safety latch: Clear');
  await shot(page, 'home-ready');
  await page.getByTestId('home-launch').click();
  await expect(page.getByTestId('machine-state-badge')).toContainText('OPERATING');
  await shot(page, 'home-detail');
  await page.getByTestId('machine-detail-back').click();
  await page.getByTestId('home-safety-stop').click();
  await page.getByTestId('safety-stop-confirm').click();
  await expect(page.getByTestId('home-command-note').last()).toContainText('is stopped.');
  await expect(page.getByTestId('home-machine-status')).toContainText('SAFETY_STOP');
  await shot(page, 'home-stopped');
  await page.getByTestId('home-safety-start').click();
  await page.getByTestId('home-release-confirm').click();
  await expect(page.getByTestId('home-machine-status')).toContainText('OPERATING');
});
