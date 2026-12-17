import { expect, test, type Page } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { createCloudFixture, mockConsoleApis, type CloudFixture } from '../helpers/mockApis';

const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();

function venueFixture(machines: Array<Record<string, unknown>>, policyProfile = 'booking'): CloudFixture {
  const fixture = createCloudFixture();
  const base = fixture.instances[0];
  fixture.venues[0].policyProfile = policyProfile;
  fixture.instances = machines.map((machine, index) => ({
    ...base, instanceId: `i${index + 1}`, displayName: `Bay ${index + 1}`, healthState: 'healthy', linkUp: true,
    lastSeen: ago(1), treadmillState: 'USER_STANDBY', safetyLatched: false, sessionActive: false, ...machine,
  }));
  return fixture;
}

async function open(page: Page, fixture: CloudFixture, role: Parameters<typeof signInAs>[1] = 'venueAdmin') {
  await mockConsoleApis(page, fixture);
  await signInAs(page, role, { cloudConsole: true });
}

const trainee = (over: Record<string, unknown>) => ({
  userId: 't1', displayName: 'Riley Chen', cohortId: 'c1', blockId: 'b1', optionId: 'c1:b1', resourceId: 'i1', machineName: 'Bay 1',
  mediaId: 'm1', scenario: 'Cargo Run', checkedIn: true, eligibility: 'eligible', reservationId: 'slot-1', timeLabel: '09:00 - 09:30',
  linkUp: true, safetyLatched: false, runElapsedSeconds: null, ...over,
});
const trainingBoard = (trainees: Array<Record<string, unknown>>) => ({
  cohorts: [{ id: 'c1:b1', cohortId: 'c1', blockId: 'b1', name: 'Recruits A', label: 'Recruits A (09:00 - 09:30)' }],
  media: [{ mediaId: 'm1', title: 'Cargo Run', stagedMachines: 1, classMachines: 2, stagedAcrossFleet: false }],
  trainees,
});

test.describe('FR-SW-UI-018 Venue Dashboard', () => {
  test('a belt that moves with no Player session still has a Safety Stop', async ({ page }) => {
    const fixture = venueFixture([{ treadmillState: 'OPERATING', sessionActive: false }]);
    fixture.sessions = [];
    await open(page, fixture);
    await expect(page.getByTestId('venue-activity-i1')).toContainText('OPERATING');
    await expect(page.getByTestId('venue-booking-i1')).toContainText('no Player session');
    await expect(page.getByTestId('venue-safety-stop-i1')).toBeEnabled();
  });

  test('a stop says what the machine did, and the other machines can be stopped meanwhile', async ({ page }) => {
    const fixture = venueFixture([{ treadmillState: 'OPERATING', sessionActive: true }, { treadmillState: 'OPERATING', sessionActive: true }]);
    await open(page, fixture);
    await page.getByTestId('venue-safety-stop-i1').click();
    await page.getByTestId('safety-stop-confirm').click();
    const notes = page.getByTestId('venue-command-note');
    await expect(notes).toContainText('Safety stop sent to Bay 1. Waiting for it to confirm');
    // Still waiting for Bay 1, and Bay 2 is not blocked.
    await page.getByTestId('venue-safety-stop-i2').click();
    await page.getByTestId('safety-stop-confirm').click();
    await expect(notes).toHaveCount(2);
    fixture.commandAnswer = { status: 'refused', detail: 'The belt controller did not answer' };
    await expect(notes.first()).toContainText('did not stop: The belt controller did not answer');
    await expect(notes.first()).toHaveClass(/colorError/);
  });

  test('Stop All names the machine it could not reach', async ({ page }) => {
    const fixture = venueFixture([{ treadmillState: 'OPERATING', sessionActive: true }, { linkUp: false, sessionActive: true, treadmillState: 'OPERATING', lastSeen: ago(60) }]);
    fixture.stopAllRefused = [{ instanceId: 'i2', displayName: 'Bay 2', code: 'LINK_DOWN' }];
    await open(page, fixture);
    await expect(page.getByTestId('venue-activity-i2')).toContainText('Link down');
    await expect(page.getByTestId('venue-link-i2')).toContainText('It was running. Stop it at the machine');
    await expect(page.getByTestId('venue-safety-stop-i2')).toHaveCount(0);
    await page.getByTestId('venue-stop-all').click();
    await page.getByTestId('safety-stop-confirm').click();
    const note = page.getByTestId('venue-command-note');
    await expect(note).toContainText('The stop did not reach Bay 2');
    fixture.commandAnswer = { status: 'applied' };
    await expect(note).toContainText('1 machine stopped. Not confirmed: Bay 2. Go to it now');
    expect(fixture.stopAllCalls).toBe(1);
  });

  test('an alert filters the machines, and one machine is one alert', async ({ page }) => {
    const fixture = venueFixture([{ safetyLatched: true, treadmillState: 'SAFETY_STOP' }, {}]);
    await open(page, fixture);
    await expect(page.getByTestId('venue-stat-alerts')).toContainText('1 Action Needed');
    await page.getByTestId('venue-alert-safety_stop').click();
    await expect(page.getByTestId('venue-machine-i2')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show all machines' }).click();
    await expect(page.getByTestId('venue-machine-i2')).toBeVisible();
  });

  test('New Walk-in opens the walk-in form', async ({ page }) => {
    await open(page, venueFixture([{}]), 'frontDesk');
    await page.getByTestId('menu-venue').click();
    await page.getByTestId('venue-new-walk-in').click();
    await expect(page.getByRole('dialog')).toContainText(/walk-in/i);
  });

  test('a training venue pauses a run and gets no booking buttons', async ({ page }) => {
    const fixture = venueFixture([{ treadmillState: 'OPERATING', sessionActive: true }], 'training');
    fixture.availability = (grid) => ({
      ...grid,
      machines: [{ instanceId: 'i1', displayName: 'Bay 1' }],
      reservations: [{ slotId: 's', resourceId: 'i1', userId: 'user-demo-001', mediaId: 'm1', titleName: 'Cargo Run', status: 'checked_in', startTime: ago(60), endTime: ago(-1200) }],
    });
    await open(page, fixture);
    await page.getByTestId('menu-venue').click();
    await expect(page.getByTestId('venue-link-i1')).toContainText('Cargo Run');
    await expect(page.getByTestId('venue-new-walk-in')).toHaveCount(0);
    await expect(page.getByTestId('venue-switch-i1')).toBeVisible();
    await page.getByTestId('venue-pause-i1').click();
    await expect.poll(() => fixture.machineCommands.map((command) => command.type)).toEqual(['session-pause']);
    Object.assign(fixture.instances[0], { treadmillState: 'USER_STANDBY', paused: true });
    await expect(page.getByTestId('venue-resume-i1')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('venue-activity-i1')).toContainText('PAUSED');
  });
});

test.describe('FR-SW-SVC-045 Live Queue', () => {
  const tile = (over: Record<string, unknown>) => ({
    instanceId: 'i1', displayName: 'TP-01', dispatchState: 'ready', linkUp: true, safetyLatched: false, available: true,
    gate: { status: 'unknown', sensedOk: true }, ...over,
  });
  function queueFixture(machines: Array<Record<string, unknown>>, waitlist: Array<Record<string, unknown>> = []) {
    const fixture = venueFixture([{}], 'theme_park');
    const { venueId } = fixture.venues[0];
    fixture.dispatchQueues = { [venueId]: { venueId, policyProfile: 'theme_park', paused: false, headcount: 0, readyMachines: machines.filter((m) => m.available).length, machines, waitlist } };
    return fixture;
  }

  test('a stopped or disconnected machine never reads ready', async ({ page }) => {
    await open(page, queueFixture([
      tile({}),
      tile({ instanceId: 'i2', displayName: 'TP-02', safetyLatched: true, available: false, gate: { status: 'stopped', sensedOk: false } }),
      tile({ instanceId: 'i3', displayName: 'TP-03', linkUp: false, available: false, gate: { status: 'offline', sensedOk: false } }),
      tile({ instanceId: 'i4', displayName: 'TP-04', available: false, dispatchState: 'in_cycle', cycleSecondsLeft: 90, startStatus: 'no_answer' }),
    ]));
    await expect(page.getByTestId('lq-stat-ready')).toContainText('1');
    await expect(page.getByTestId('lq-stat-ready')).toContainText('2 stopped or not connected');
    await expect(page.getByTestId('lq-machine-i1')).toContainText('Gate checked at start');
    await expect(page.getByTestId('lq-machine-i2')).toContainText('Safety Stop');
    await expect(page.getByTestId('lq-machine-i3')).toContainText('Not Connected');
    await expect(page.getByTestId('lq-machine-i4')).toContainText('The machine has not answered');
  });

  test('a party is dispatched in one request, and a refusal stays on screen', async ({ page }) => {
    const entry = { entryId: 'e1', status: 'called', calledAt: ago(5), partySize: 2, boardingSecondsLeft: 42, gateOkCount: 2, assignedInstanceIds: ['i1', 'i2'], queueCode: 'GP-01', color: '#f57c00', colorName: 'Orange' };
    const fixture = queueFixture([
      tile({ dispatchState: 'loading', available: false, assignedEntryId: 'e1' }),
      tile({ instanceId: 'i2', displayName: 'TP-02', dispatchState: 'loading', available: false, assignedEntryId: 'e1' }),
    ], [entry]);
    fixture.partyDispatchError = 'TP-02 is stopped for safety';
    await open(page, fixture);
    await expect(page.getByTestId('lq-card-e1')).toContainText('0:42 left');
    await page.getByTestId('lq-dispatch-group-e1').click();
    await expect(page.getByTestId('live-queue-note')).toContainText('TP-02 is stopped for safety');
    // The queue is read again every 2 seconds. That must not clear it.
    await page.waitForTimeout(3000);
    await expect(page.getByTestId('live-queue-note')).toContainText('TP-02 is stopped for safety');
    expect(fixture.partyDispatches).toEqual(['e1']);
    // The boarding machines open from the keyboard.
    await page.getByTestId('lq-machines-e1').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('live-queue-bay-sheet')).toContainText('TP-02');
  });

  test('Edit Group shows without a mouse, and a ride stop is confirmed', async ({ page }) => {
    const fixture = queueFixture([tile({ dispatchState: 'in_cycle', available: false, cycleSecondsLeft: 60, startStatus: 'started' })], [
      { entryId: 'e1', status: 'waiting', partySize: 1 }, { entryId: 'e2', status: 'waiting', partySize: 2 },
    ]);
    await page.setViewportSize({ width: 820, height: 1180 });
    await open(page, fixture, 'frontDesk');
    const edit = page.getByTestId('lq-edit-group-e2');
    await expect(edit).toBeVisible();
    expect((await edit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.getByTestId('lq-machine-i1').click();
    await page.getByTestId('ride-safety-stop').click();
    expect(fixture.machineCommands).toEqual([]);
    await page.getByTestId('safety-stop-confirm').click();
    await expect.poll(() => fixture.machineCommands.map((command) => command.type)).toEqual(['safety-stop']);
  });
});

test.describe('FR-SW-SVC-035 Training Dashboard', () => {
  async function openTraining(page: Page, fixture: CloudFixture, role: Parameters<typeof signInAs>[1] = 'venueAdmin') {
    await open(page, fixture, role);
    await page.getByTestId('menu-cohorts').click();
    await expect(page.getByRole('heading', { name: 'Training Dashboard' })).toBeVisible();
  }

  test('each trainee row offers only what fits the machine', async ({ page }) => {
    const fixture = venueFixture([{}], 'training');
    fixture.trainingBoard = trainingBoard([
      trainee({ sessionStatus: 'in_run', action: 'safety_stop', runElapsedSeconds: 61 }),
      trainee({ userId: 't2', resourceId: 'i2', machineName: 'Bay 2', sessionStatus: 'stopped', action: 'safety_start' }),
      trainee({ userId: 't3', resourceId: 'i3', sessionStatus: 'link_down', action: null }),
      trainee({ userId: 't4', resourceId: 'i4', sessionStatus: 'finished', action: null }),
      trainee({ userId: 't5', resourceId: 'i5', sessionStatus: 'blocked', action: 'resolve', eligibility: 'action_needed', eligibilityReason: 'Waiver not signed', checkedIn: false }),
    ]);
    await openTraining(page, fixture);
    await expect(page.getByTestId('cr-trainee-t1')).toContainText('In Run • 1m 01s');
    await expect(page.getByTestId('cr-trainee-t1')).toContainText('09:00 - 09:30');
    await expect(page.getByTestId('cr-trainee-t2')).toContainText('Safety Stop');
    await expect(page.getByTestId('cr-action-t2')).toHaveText('Safety Start');
    await expect(page.getByTestId('cr-trainee-t3')).toContainText('Machine not connected');
    await expect(page.getByTestId('cr-action-t3')).toHaveCount(0);
    await expect(page.getByTestId('cr-action-t4')).toHaveCount(0);
    await expect(page.getByTestId('cr-stat-action')).toContainText('3');

    await page.getByTestId('cr-action-t2').click();
    await page.getByTestId('training-release-confirm').click();
    await page.getByTestId('cr-pause-t1').click();
    await expect.poll(() => fixture.machineCommands.map((command) => `${command.instanceId} ${command.type}`)).toEqual(['i2 safety-start', 'i1 session-pause']);
    await page.getByTestId('cr-action-t5').click();
    await expect(page.getByTestId('menu-users')).toHaveClass(/Mui-selected/);
  });

  test('a failed refresh keeps the roster, and Stop All still works', async ({ page }) => {
    const fixture = venueFixture([{ treadmillState: 'OPERATING', sessionActive: true }], 'training');
    fixture.trainingBoard = trainingBoard([trainee({ sessionStatus: 'in_run', action: 'safety_stop' })]);
    await openTraining(page, fixture);
    await expect(page.getByTestId('cr-trainee-t1')).toBeVisible();
    fixture.trainingBoardDown = true;
    await page.getByTestId('training-stop-all').click();
    await page.getByTestId('safety-stop-confirm').click();
    await expect(page.getByTestId('training-load-error')).toContainText('could not be refreshed');
    await expect(page.getByTestId('cr-trainee-t1')).toBeVisible();
    await expect(page.getByTestId('training-command-note')).toContainText('Safety stop sent to 1 machine');
    fixture.trainingBoardDown = false;
    await expect(page.getByTestId('training-load-error')).toHaveCount(0, { timeout: 15_000 });
  });
});
