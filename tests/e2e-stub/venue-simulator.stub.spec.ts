import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { openMenuItem } from '../helpers/menuNav';
import { forwardCloud, resetData, staffCall } from './support';

// FR-SW-CFG-011 on the real cloud code: the page starts, shows, and removes real simulator runs.
// Every venue ID here is new, so the run makes the venue and removal deletes it.
test.beforeEach(async ({ page }) => {
  await resetData();
  await forwardCloud(page);
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await openMenuItem(page, 'organization', 'menu-venue-simulator');
  await expect(page.getByTestId('sim-field-target.venueId')).toBeVisible();
});

const choose = async (page, testId: string, name: string) => {
  await page.getByTestId(testId).click();
  await page.getByRole('option', { name, exact: true }).click();
};
const venue = async (page, id: string) => {
  await page.getByTestId('sim-field-target.venueId').fill(id);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('sim-field-target.venueId')).toHaveValue(id);
};
const runs = async () => (await staffCall('/venue-simulator/runs')).body.runs;

test('a batch run shows its results and machines, and is removed only after a question', async ({ page }) => {
  await venue(page, 'sim-e2e-batch');
  await choose(page, 'venue-simulator-run-type', 'Batch');
  await expect(page.getByTestId('venue-simulator-speed')).toHaveCount(0);
  await page.getByTestId('venue-simulator-start').click();
  await expect(page.getByTestId('venue-simulator-notice')).toContainText('passed');
  await expect(page.getByTestId('venue-simulator-status')).toHaveText('Passed');
  await expect(page.getByTestId('venue-simulator-steps')).toContainText('D12');
  await expect(page.getByTestId('venue-simulator-machines')).toContainText('Simulated machines');
  expect((await runs())[0]).toMatchObject({ executionMode: 'batch', venueId: 'sim-e2e-batch', outcome: 'pass' });

  const remove = page.getByRole('button', { name: /^Remove sim-/ }).first();
  await remove.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  expect((await staffCall('/venues/sim-e2e-batch')).status).toBe(200);
  await remove.click();
  await page.getByTestId('venue-simulator-confirm-remove').click();
  await expect(page.getByTestId('venue-simulator-notice')).toContainText('Removed the records');
  expect((await staffCall('/venues/sim-e2e-batch')).status).toBe(404);
});

test('a run whose setup fails is shown as an error with the reason', async ({ page }) => {
  const made = await staffCall('/venue-simulator/runs', { executionMode: 'batch', presetId: 'booking.happy-path', venueId: 'sim-e2e-home' }, 'POST');
  expect(made.status).toBe(201);
  expect((await staffCall(`/venue-simulator/runs/${made.body.run.runId}/stop`, { keepRecords: true }, 'POST')).status).toBe(200);
  // The catalog lists the venue that run made, but not for another venue type.
  await openMenuItem(page, 'organization', 'menu-accounts');
  await openMenuItem(page, 'organization', 'menu-venue-simulator');
  await page.getByTestId('sim-mode-theme_park').click();
  await page.getByTestId('sim-field-target.venueId').click();
  await expect(page.getByRole('option', { name: /sim-e2e-home/ })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByTestId('sim-mode-booking').click();
  await venue(page, 'sim-e2e-fail');
  await page.getByRole('button', { name: /^Safety gate/ }).click();
  await page.getByTestId('sim-field-gate.boundaryCheck').click();
  await page.getByRole('option', { name: 'fail', exact: true }).click();
  await choose(page, 'venue-simulator-run-type', 'Batch');
  await page.getByTestId('venue-simulator-start').click();
  const notice = page.getByTestId('venue-simulator-notice');
  await expect(notice).toContainText('failed');
  await expect(notice).toHaveClass(/Error/);
  await expect(notice).toContainText(/boundary/i);
  await expect(page.getByTestId('venue-simulator-status')).toHaveText('Failed');
});

test('a live run moves, pauses, takes an event, and stops after a question', async ({ page }) => {
  await venue(page, 'sim-e2e-live');
  await choose(page, 'venue-simulator-speed', '5×');
  await page.getByTestId('venue-simulator-start').click();
  await expect(page.getByTestId('venue-simulator-notice')).toContainText('Live run started');
  await expect(page.getByTestId('venue-simulator-start')).toBeDisabled();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByTestId('venue-simulator-status')).toHaveText('Paused');
  expect((await runs())[0].status).toBe('paused');
  await page.getByRole('button', { name: 'Walk-in', exact: true }).click();
  await expect(page.getByTestId('venue-simulator-notice')).toContainText('Walk-in:');
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByTestId('venue-simulator-status')).toHaveText('Live');

  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('button', { name: 'Stop and keep records' }).click();
  await expect(page.getByTestId('venue-simulator-status')).toHaveText('Stopped');
  expect((await staffCall('/venues/sim-e2e-live')).status).toBe(200);
});
