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
    await signInAs(page, 'venueAdmin');

    await expect(page.getByTestId('venue-link-i1')).toContainText('Link up · Standby');
    await page.getByTestId('venue-open-machine-i1').click();
    await expect(page.getByTestId('machine-detail')).toContainText('Standby');

    await expect(page.getByTestId('machine-service-CameraSimulator')).toContainText('starts with a session');
    await expect(page.getByTestId('machine-service-CameraSimulator').getByRole('button')).toHaveCount(0);
    await expect(page.getByTestId('machine-service-UserController')).toContainText('failed · restarted 3×');
    await expect(page.getByTestId('machine-service-SafetyController')).toContainText('Safety-critical');

    await expect(page.getByTestId('machine-commands')).toContainText('No remote commands yet');
    await page.getByTestId('machine-service-service-start-UserController').click();
    await expect(page.getByTestId('venue-command-note')).toContainText('Start sent for UserController');
    await expect(page.getByTestId('machine-command-cmd-mock-1')).toContainText('Start UserController · waiting for the machine');
    Object.assign(fixture.machineCommands[0], { status: 'refused', detail: 'The machine could not start UserController' });
    await expect(page.getByTestId('machine-command-cmd-mock-1')).toContainText('refused: The machine could not start UserController');

    await page.getByTestId('machine-service-service-stop-SafetyController').click();
    await expect(page.getByRole('dialog')).toContainText('SafetyController is safety-critical');
    await page.getByRole('button', { name: 'Cancel' }).click();
    expect(fixture.machineCommands.map((command) => command.type)).toEqual(['service-start']);

    await page.getByTestId('machine-service-service-stop-SafetyController').click();
    await page.getByTestId('service-stop-confirm').click();
    await expect(page.getByTestId('venue-command-note')).toContainText('Stop sent for SafetyController');
    expect(fixture.machineCommands).toEqual([
      expect.objectContaining({ instanceId: 'i1', type: 'service-start', serviceName: 'UserController' }),
      expect.objectContaining({ instanceId: 'i1', type: 'service-stop', serviceName: 'SafetyController' }),
    ]);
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

  test('Safety stop is offered only while a session is running', async ({ page }) => {
    const fixture = linkedFixture({ sessionActive: true });
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'venueAdmin');
    await expect(page.getByTestId('venue-safety-stop-i1')).toBeEnabled();
    await expect(page.getByTestId('venue-safety-start-i1')).toHaveCount(0);
    await expect(page.getByTestId('venue-activity-i1')).not.toContainText('Open');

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

  test('an operator on the machine console is pointed to its own Safety Stop button', async ({ page }) => {
    await mockConsoleApis(page, linkedFixture({ safetyLatched: true }));
    await signInAs(page, 'operator');
    await expect(page.getByTestId('venue-stop-local-i1')).toContainText('Safety Stop button at the top');
    await expect(page.getByTestId('venue-safety-stop-i1')).toHaveCount(0);
    await expect(page.getByTestId('venue-open-machine-i1')).toHaveCount(0);
  });
});
