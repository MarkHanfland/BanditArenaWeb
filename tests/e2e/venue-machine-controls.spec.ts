import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { createCloudFixture, mockConsoleApis } from '../helpers/mockApis';

function linkedFixture({ safetyLatched = false, sessionActive = false } = {}) {
  const fixture = createCloudFixture();
  Object.assign(fixture.instances[0], {
    linkUp: true,
    healthState: 'healthy',
    lastSeen: new Date().toISOString(),
    treadmillState: safetyLatched ? 'SAFETY_STOP' : (sessionActive ? 'OPERATING' : 'USER_STANDBY'),
    safetyLatched,
    sessionActive,
    services: [
      { serviceName: 'CameraSimulator', running: false, enabled: true, failed: false, lifecycle: 'session', safetyCritical: false, restartCount: 0 },
      { serviceName: 'SafetyController', running: true, enabled: true, failed: false, lifecycle: 'core', safetyCritical: true, restartCount: 0 },
      { serviceName: 'UserController', running: false, enabled: true, failed: true, lifecycle: 'core', safetyCritical: false, restartCount: 3 },
    ],
  });
  return fixture;
}

test.describe('FR-SW-UI-018 remote machine controls on the venue dashboard', () => {
  test('each service row has its own actions, and stopping a safety-critical service is confirmed', async ({ page }) => {
    const fixture = linkedFixture();
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'venueAdmin', { cloudConsole: true });

    await expect(page.getByTestId('venue-link-i1')).toContainText('Gate checked at start');
    await page.getByTestId('venue-open-machine-i1').click();
    await expect(page.getByTestId('machine-state-badge')).toContainText('USER_STANDBY');
    await page.getByTestId('machine-tab-services').click();

    await expect(page.getByTestId('machine-service-CameraSimulator')).toContainText('starts with a session');
    await expect(page.getByTestId('machine-service-CameraSimulator').getByRole('button')).toHaveCount(0);
    await expect(page.getByTestId('machine-service-UserController')).toContainText('failed');
    await expect(page.getByTestId('machine-service-SafetyController')).toContainText('Safety-critical');

    await expect(page.getByTestId('machine-commands')).toContainText('No remote commands yet');
    await page.getByRole('button', { name: 'Start UserController' }).click();
    await expect(page.getByTestId('machine-service-note')).toContainText('Start sent for UserController');
    await expect(page.getByTestId('machine-command-cmd-mock-1')).toContainText('Start UserController · waiting for the machine');
    Object.assign(fixture.machineCommands[0], { status: 'refused', detail: 'The machine could not start UserController' });
    await expect(page.getByTestId('machine-command-cmd-mock-1')).toContainText('refused: The machine could not start UserController');
    // On screen, not only in the page: the panel clips what does not scroll.
    await page.getByTestId('machine-command-cmd-mock-1').scrollIntoViewIfNeeded();
    await expect(page.getByTestId('machine-command-cmd-mock-1')).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Stop SafetyController' })).toBeInViewport({ ratio: 1 });

    await page.getByRole('button', { name: 'Stop SafetyController' }).click();
    await expect(page.getByRole('dialog')).toContainText('SafetyController is safety-critical');
    await page.getByRole('button', { name: 'Cancel' }).click();
    expect(fixture.machineCommands.map((command) => command.type)).toEqual(['service-start']);

    await page.getByRole('button', { name: 'Stop SafetyController' }).click();
    await page.getByTestId('service-stop-confirm').click();
    await expect(page.getByTestId('machine-service-note')).toContainText('Stop sent for SafetyController');
    expect(fixture.machineCommands).toEqual([
      expect.objectContaining({ instanceId: 'i1', type: 'service-start', serviceName: 'UserController' }),
      expect.objectContaining({ instanceId: 'i1', type: 'service-stop', serviceName: 'SafetyController' }),
    ]);
  });

  test('on a tablet the service actions are on screen, and a long event list can be scrolled', async ({ page }) => {
    const fixture = linkedFixture();
    Object.assign(fixture.instances[0], {
      transitions: Array.from({ length: 40 }, (_, seq) => ({
        seq, at: new Date(Date.now() - seq * 60000).toISOString(), treadmillState: 'SAFETY_STOP', safetyLatched: true, message: `Stop ${seq}`,
      })),
    });
    await mockConsoleApis(page, fixture);
    await page.setViewportSize({ width: 820, height: 900 });
    await signInAs(page, 'venueAdmin', { cloudConsole: true });
    await page.getByTestId('venue-open-machine-i1').click();
    await page.getByTestId('machine-tab-services').click();
    await expect(page.getByRole('button', { name: 'Stop SafetyController' })).toBeInViewport({ ratio: 1 });
    await page.getByTestId('machine-tab-events').click();
    const panel = page.getByTestId('machine-tab-scroll');
    await expect.poll(() => panel.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    })).toBeGreaterThan(0);
  });

  test('a refused service command stays on screen', async ({ page }) => {
    const fixture = linkedFixture();
    await mockConsoleApis(page, fixture);
    await page.route('**/api/venues/*/devices/*/commands', (route) => route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Machine link is down', code: 'LINK_DOWN' }),
    }));
    await signInAs(page, 'venueAdmin', { cloudConsole: true });
    await page.getByTestId('venue-open-machine-i1').click();
    await page.getByTestId('machine-tab-services').click();
    await page.getByRole('button', { name: 'Start UserController' }).click();
    await expect(page.getByTestId('machine-service-note')).toContainText('Failed to start UserController');
    // The service list is read again every 2 seconds. That must not clear the refusal.
    await page.waitForTimeout(2500);
    await expect(page.getByTestId('machine-service-note')).toContainText('Failed to start UserController');
  });

  test('a stop during a session shows the stop, and the machine can still be opened', async ({ page }) => {
    const fixture = linkedFixture({ safetyLatched: true, sessionActive: true });
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'venueAdmin');
    await expect(page.getByTestId('venue-machine-i1')).toHaveAttribute('data-mode', 'safety_stop');
    await expect(page.getByTestId('venue-safety-start-i1')).toBeVisible();
    await page.getByTestId('venue-open-machine-i1').click();
    await expect(page.getByTestId('machine-safety-start')).toBeVisible();
  });

  test('a checked-in player can be started from the card, and the card opens from the keyboard', async ({ page }) => {
    const fixture = linkedFixture();
    fixture.availability = (grid) => ({
      ...grid,
      machines: [{ instanceId: 'i1', displayName: 'Lab Bay 1' }],
      reservations: [{
        slotId: 'slot-now', resourceId: 'i1', userId: 'user-demo-001', mediaId: 'm1', status: 'checked_in',
        startTime: new Date(Date.now() - 60 * 1000).toISOString(),
        endTime: new Date(Date.now() + 29 * 60 * 1000).toISOString(),
      }],
    });
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'venueAdmin');
    const start = page.getByTestId('venue-start-session-i1');
    await expect(start).toBeVisible();
    // A covered button fails the trial click.
    await start.click({ trial: true });

    await page.getByTestId('venue-open-machine-i1').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('machine-detail-screen')).toBeVisible();
  });

  test('a stopped machine offers Safety start after a confirmation', async ({ page }) => {
    const fixture = linkedFixture({ safetyLatched: true });
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'venueAdmin');

    await expect(page.getByTestId('venue-link-i1')).toContainText('Safety Stop');
    await page.getByTestId('venue-safety-start-i1').click();
    await expect(page.getByRole('dialog')).toContainText('Release the safety stop?');
    await page.getByTestId('safety-start-confirm').click();
    await expect(page.getByTestId('venue-command-note')).toContainText('Safety start sent');
    expect(fixture.machineCommands).toEqual([expect.objectContaining({ instanceId: 'i1', type: 'safety-start' })]);
  });

  test('Safety stop is offered only while a session is running and requires confirmation', async ({ page }) => {
    const fixture = linkedFixture({ sessionActive: true });
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'venueAdmin');
    await expect(page.getByTestId('venue-safety-stop-i1')).toBeEnabled();
    await expect(page.getByTestId('venue-safety-start-i1')).toHaveCount(0);
    await expect(page.getByTestId('venue-activity-i1')).not.toContainText('Open');

    await page.getByTestId('venue-safety-stop-i1').click();
    await expect(page.getByTestId('safety-stop-confirm-dialog')).toContainText('Safety Stop');
    await page.getByTestId('safety-stop-confirm-cancel').click();
    expect(fixture.machineCommands.map((command) => command.type)).toEqual([]);

    await page.getByTestId('venue-safety-stop-i1').click();
    await page.getByTestId('safety-stop-confirm').click();
    await expect(page.getByTestId('venue-command-note')).toContainText('Safety stop sent');
    expect(fixture.machineCommands).toEqual([expect.objectContaining({ instanceId: 'i1', type: 'safety-stop' })]);

    Object.assign(fixture.instances[0], { sessionActive: false, treadmillState: 'USER_STANDBY' });
    await page.getByTestId('venue-dashboard-refresh').click();
    await expect(page.getByTestId('venue-safety-stop-i1')).toHaveCount(0);
  });

  test('Front Desk can stop and release a machine but gets no service controls', async ({ page }) => {
    const fixture = linkedFixture({ safetyLatched: true });
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'frontDesk');
    await page.getByTestId('menu-venue').click();
    await expect(page.getByTestId('venue-link-i1')).toContainText('Safety Stop');
    await expect(page.getByTestId('venue-safety-stop-i1')).toHaveCount(0);
    await expect(page.getByTestId('venue-open-machine-i1')).toHaveCount(0);
    await expect(page.getByTestId('venue-open-machines')).toHaveCount(0);
    await page.getByTestId('venue-safety-start-i1').click();
    await page.getByTestId('safety-start-confirm').click();
    await expect(page.getByTestId('venue-command-note')).toContainText('Safety start sent');
    expect(fixture.machineCommands).toEqual([expect.objectContaining({ instanceId: 'i1', type: 'safety-start' })]);
  });

  test('an Operator stops and releases a machine, and asks the cloud only for what an Operator may read', async ({ page }) => {
    const fixture = linkedFixture({ safetyLatched: true });
    await mockConsoleApis(page, fixture);
    const refusable: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (/\/api\/(users|play-groups|sessions|incidents|media|reservations)$/.test(pathname)) refusable.push(pathname);
    });
    await signInAs(page, 'operator', { cloudConsole: true });
    await expect(page.getByTestId('venue-link-i1')).toContainText('Safety Stop');
    await expect(page.getByTestId('venue-open-machine-i1')).toHaveCount(0);
    await expect(page.getByTestId('venue-new-walk-in')).toHaveCount(0);
    await expect(page.getByTestId('venue-scan-pass')).toHaveCount(0);
    await page.getByTestId('venue-safety-start-i1').click();
    await page.getByTestId('safety-start-confirm').click();
    await expect(page.getByTestId('venue-command-note')).toContainText('Safety start sent');

    Object.assign(fixture.instances[0], { safetyLatched: false, sessionActive: true, treadmillState: 'OPERATING' });
    await page.getByTestId('venue-dashboard-refresh').click();
    await expect(page.getByTestId('venue-safety-stop-i1')).toBeVisible();
    await page.getByTestId('venue-stop-all').click();
    await page.getByTestId('safety-stop-confirm').click();
    await expect(page.getByTestId('venue-command-note').last()).toContainText('Safety stop sent to 1 machine');
    expect(fixture.stopAllCalls).toBe(1);
    expect(fixture.machineCommands.map((command) => command.type)).toEqual(['safety-start', 'safety-stop']);
    expect(refusable).toEqual([]);
  });

  test('on a Live Queue an Operator runs the rides and leaves the queue to the Front Desk', async ({ page }) => {
    const fixture = createCloudFixture();
    const tile = { instanceId: 'i1', displayName: 'TP-01', dispatchState: 'closed', closedReason: 'Safety Stop Latched', linkUp: true, safetyLatched: true, gate: { sensedOk: true } };
    const venue = fixture.venues[0];
    venue.policyProfile = 'theme_park';
    fixture.dispatchQueues = { [venue.venueId]: {
      venueId: venue.venueId, policyProfile: 'theme_park', paused: false, headcount: 0, readyMachines: 0, machines: [tile], waitlist: [],
    } };
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'operator', { cloudConsole: true });
    await expect(page.getByTestId('live-queue-add')).toBeDisabled();
    await expect(page.getByTestId('live-queue-stop-all')).toBeEnabled();
    await page.getByTestId('lq-machine-i1').click();
    await expect(page.getByTestId('ride-controls-state')).toContainText('Safety stop');
    await expect(page.getByTestId('ride-return')).toHaveCount(0);
    await page.getByTestId('ride-safety-start').click();
    await expect(page.getByRole('dialog')).toContainText('Release the safety stop?');
    await page.getByTestId('ride-safety-start-confirm').click();
    await expect(page.getByTestId('ride-controls-note')).toContainText('Safety start sent');
    expect(fixture.machineCommands).toEqual([expect.objectContaining({ instanceId: 'i1', type: 'safety-start' })]);
    tile.safetyLatched = false;
    await expect(page.getByTestId('ride-return')).toBeVisible();
    await expect(page.getByTestId('ride-safety-stop')).toBeEnabled();
  });
});
