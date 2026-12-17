import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { signInAsCloudAdmin, signInAsFleetAdmin, signInAsVenueAdmin } from '../helpers/auth';
import { createCloudFixture, mockCloudApi, mockConsoleApis } from '../helpers/mockApis';
import { openMenuItem } from '../helpers/menuNav';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('enrollment happy path: list users and add user', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsVenueAdmin(page);

  await openMenuItem(page, 'venue', 'menu-users');
  await expect(page.getByText('Alex Runner')).toBeVisible();
  await page.getByTestId('add-user').click();
  await page.getByTestId('add-user-name').fill('New Demo User');
  await page.getByTestId('add-user-email').fill('new.demo@example.com');
  await expect(page.getByTestId('add-user-submit')).toBeDisabled();
  await page.getByTestId('add-user-age').check();
  await page.getByTestId('add-user-submit').click();
  await expect(page.getByText('Created New Demo User')).toBeVisible();
});

test('enrollment activate then start session for a pending user', async ({ page }) => {
  const fixture = createCloudFixture();
  // Start Session is offered only to a player with a booking waiting.
  fixture.reservations.push({ ...fixture.reservations[0], slotId: 'slot-jordan', userId: 'user-demo-002' });
  await mockConsoleApis(page, fixture);
  await signInAsVenueAdmin(page);

  await openMenuItem(page, 'venue', 'menu-users');
  await expect(page.getByText('Jordan Pending')).toBeVisible();
  await page.getByTestId('activate-user-demo-002').click();
  await expect(page.getByTestId('enrollment-message')).toContainText('Jordan Pending is now active');

  const started = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/session/start'));
  await page.getByTestId('start-session-user-demo-002').click();
  expect((await started).postDataJSON()).toMatchObject({ userId: 'user-demo-002', mediaId: 'm1' });
  // Start Session navigates to Dashboard (FR-SW-UI-001).
  await expect(page.getByTestId('menu-venue')).toHaveClass(/Mui-selected/);
});

test('enrollment suspend blocks a later cloud session start', async ({ page }) => {
  const fixture = createCloudFixture();
  await mockCloudApi(page, fixture);
  await signInAsVenueAdmin(page);

  await openMenuItem(page, 'venue', 'menu-users');
  await page.getByTestId('suspend-user-demo-001').click();
  await expect(page.getByTestId('enrollment-message')).toContainText('Alex Runner is now suspended');
  await expect(page.getByTestId('start-session-user-demo-001')).toBeDisabled();
});

test('session start on the device console starts the local session for an active user', async ({ page }) => {
  await mockConsoleApis(page);
  await signInAsVenueAdmin(page);

  await openMenuItem(page, 'venue', 'menu-users');
  await expect(page.getByText('Alex Runner')).toBeVisible();
  const started = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/session/start'));
  await page.getByTestId('start-session-user-demo-001').click();
  expect((await started).postDataJSON()).toMatchObject({ userId: 'user-demo-001', mediaId: 'm1' });
  await expect(page.getByTestId('menu-venue')).toHaveClass(/Mui-selected/);
});

test('SW-090: enrollment details shows safety profile when exposed', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsVenueAdmin(page);

  await openMenuItem(page, 'venue', 'menu-users');
  await expect(page.getByText('Alex Runner')).toBeVisible();
  await page.getByRole('row', { name: /Alex Runner/ }).getByRole('button', { name: 'Details' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText(/Safety:\s*178 cm,\s*72 kg/)).toBeVisible();
  await expect(page.getByText(/Enrollment:\s*active/)).toBeVisible();
});

test('session start is blocked by the license gate for a non-active user', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsVenueAdmin(page);

  await openMenuItem(page, 'venue', 'menu-users');
  await expect(page.getByText('Jordan Pending')).toBeVisible();
  await expect(page.getByTestId('start-session-user-demo-002')).toBeDisabled();
});

test('content publish flow adds a VR title', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-media-catalog');
  await expect(page.getByRole('heading', { name: 'Media Catalog' })).toBeVisible();
  await page.getByTestId('create-media').click();
  await page.getByLabel('Name').fill('Desert Dash');
  await page.getByLabel('Description').fill('A demo VR trail');
  await page.getByTestId('media-editor-save').click();
  await expect(page.getByText('Created Desert Dash')).toBeVisible();
});

test('media royalties tab shows play-time report', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-billing');
  await page.getByTestId('commerce-tab-royalties').click();
  await expect(page.getByTestId('media-royalties-table')).toBeVisible();
  await expect(page.getByText('Alpine Trail')).toBeVisible();
  await expect(page.getByTestId('media-royalties-total')).toContainText('$2.50');
});

test('SW-089: media cover upload uses asset-upload-token and objectKey PATCH only', async ({
  page,
}) => {
  const fixture = createCloudFixture();
  await mockCloudApi(page, fixture);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-media-catalog');
  await expect(page.getByRole('heading', { name: 'Media Catalog' })).toBeVisible();
  // A Bandit title has no owner organization, so it is edited from the storefront tab.
  await page.getByTestId('media-tab-licenses').click();
  await page.getByTestId('edit-media-m1').click();

  const coverPath = path.join(__dirname, '../fixtures/cover-sw089.png');
  expect(fs.existsSync(coverPath)).toBeTruthy();

  await page.getByTestId('upload-media-image-input').setInputFiles(coverPath);
  await expect(page.getByText('Image uploaded')).toBeVisible();

  expect(fixture.lastMediaPatch).toBeTruthy();
  expect(fixture.lastMediaPatch?.mediaId).toBe('m1');
  const patchBody = fixture.lastMediaPatch?.body || {};
  expect(patchBody.imageObjectKey).toMatch(/^media-assets\/m1\/image\//);
  expect(patchBody.image).toBeUndefined();
  expect(JSON.stringify(patchBody)).not.toMatch(/data:image/);

  const m1 = fixture.media.find((entry) => entry.mediaId === 'm1');
  expect(m1?.imageObjectKey).toBe(patchBody.imageObjectKey);
  expect(String(m1?.image || '')).toContain('signed.mock.local');
  expect(String(m1?.image || '')).not.toMatch(/^data:/);

  await expect(page.locator('img[alt="Cover preview"]')).toHaveAttribute(
    'src',
    /signed\.mock\.local|blob:/,
  );
});

test('fleet register flow provisions a device', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsFleetAdmin(page);

  await openMenuItem(page, 'fleet', 'menu-fleet');
  await expect(page.getByRole('heading', { name: 'Fleet' })).toBeVisible();
  await page.getByTestId('register-device').click();
  await expect(page.getByRole('dialog', { name: 'Provision Device' }).getByTestId('machine-glb-placeholder')).toBeVisible();
  await page.getByTestId('register-compute-serial').fill('BA-COMPUTE-E2E-001');
  await page.getByTestId('register-device-submit').click();
  await expect(page.getByText(/Provisioned instance-new \(SN BA-COMPUTE-E2E-001\)/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'One-time device credentials' })).toBeVisible();
  await page.getByTestId('credentials-dismiss').click();
});

test('fleet activate flow activates a provisioned device', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsFleetAdmin(page);

  await openMenuItem(page, 'fleet', 'menu-fleet');
  // Click the unit name: the centre of the row is the "Public booking" toggle, which
  // deliberately does not select the row (stopPropagation).
  const stagingRow = page.getByTestId('fleet-row-i-provisioned');
  await stagingRow.getByText('Staging Bay').click();
  await expect(stagingRow).toHaveClass(/Mui-selected/);
  await page.getByRole('tab', { name: 'Lifecycle' }).click();
  await page.getByTestId('activate-i-provisioned').click();
  await expect(page.getByText('Activated i-provisioned')).toBeVisible();
});

test('reservation grid books an open slot and cancels a booked one', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsVenueAdmin(page);

  await openMenuItem(page, 'venue', 'menu-reservations');
  await expect(page.getByRole('heading', { name: 'Reservations' })).toBeVisible();
  await expect(page.getByTestId('reservation-grid')).toBeVisible();

  // Tread 2 is open in the mock grid. A booking needs a player.
  await page.getByTestId('reservation-open-instance-2').click();
  await expect(page.getByTestId('reservation-book-confirm')).toBeDisabled();
  await page.getByLabel('Player', { exact: true }).fill('Alex');
  await page.getByTestId('reservation-player').getByRole('button', { name: /Alex Runner/ }).click();
  await page.getByTestId('reservation-book-confirm').click();
  await expect(page.getByTestId('reservations-message')).toContainText('Reservation booked');
  await page.getByRole('button', { name: 'OK', exact: true }).click();

  // Tread 1, first half hour holds the mock reservation.
  await page.getByTestId('slot-instance-1-0').click();
  await expect(page.getByTestId('reservation-detail')).toBeVisible();
  await expect(page.getByTestId('reservation-detail-card')).toBeVisible();
  await page.getByTestId('reservation-cancel').click();
  await page.getByTestId('reservation-cancel-confirm-btn').click();
  await expect(page.getByTestId('reservations-message')).toContainText('Reservation cancelled');
});

test('staff assign role records a venue operator', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-staff');
  await expect(page.getByRole('heading', { name: 'Staff & roles' })).toBeVisible();
  await page.getByTestId('staff-principal').fill('op@example.com');
  await page.getByTestId('staff-assign').click();
  await expect(page.getByTestId('staff-message')).toContainText('Invitation sent to op@example.com');
  await expect(page.getByRole('cell', { name: 'op@example.com', exact: true })).toBeVisible();
});

test('billing issue and revoke license', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsFleetAdmin(page);

  await openMenuItem(page, 'organization', 'menu-billing');
  await expect(page.getByRole('heading', { name: 'Commerce' })).toBeVisible();
  await page.getByTestId('commerce-tab-licensing').click();
  await expect(page.getByTestId('license-plan-catalog')).toBeVisible();
  await expect(page.getByTestId('license-plan-content_basic')).toContainText('media-demo-001');
  await expect(page.getByTestId('license-plan-venue_pro')).toContainText('All published titles');
  await expect(page.getByTestId('license-plan-venue_pro')).toContainText('10');
  await page.getByTestId('issue-license').click();
  await page.getByTestId('issue-license-submit').click();
  await expect(page.getByTestId('billing-message')).toContainText('Issued lic-new-2');
  await page.getByTestId('revoke-lic-demo-001').click();
  await expect(page.getByTestId('billing-message')).toContainText('Revoked lic-demo-001');
});

test('commerce offerings BOM and revenue tabs', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-billing');
  await page.getByTestId('commerce-tab-offerings').click();
  await expect(page.getByTestId('commerce-offerings-table')).toBeVisible();
  await expect(page.getByText('BA-CORE-BUNDLE')).toBeVisible();
  await expect(page.getByText('BA-PRO-BUNDLE')).toBeVisible();

  await page.getByTestId('commerce-tab-models').click();
  await expect(page.getByTestId('commerce-bom-table')).toBeVisible();
  await expect(page.getByText('hw-compute')).toBeVisible();

  await page.getByTestId('commerce-tab-revenue').click();
  await expect(page.getByTestId('commerce-revenue')).toBeVisible();
  await expect(page.getByTestId('revenue-total')).toContainText('$63,488');
});

test('commerce spare order submits for a device', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-billing');
  await page.getByTestId('commerce-tab-offerings').click();
  await page.getByTestId('commerce-create-order').click();
  // Default SKU is BA-SPARE-MEMBRANE; MUI Select puts data-testid on the hidden native input.
  await expect(page.getByTestId('order-sku')).toHaveValue('BA-SPARE-MEMBRANE');
  await page.getByTestId('order-submit').click();
  await expect(page.getByTestId('billing-message')).toContainText('Order ord-');
});

test('commerce multi-unit quote does not create an order', async ({ page }) => {
  const fixture = createCloudFixture();
  await mockCloudApi(page, fixture);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-billing');
  await page.getByTestId('commerce-tab-quotes').click();
  await page.getByTestId('commerce-create-quote').click();
  await expect(page.getByTestId('quote-sku')).toHaveValue('BA-CORE-BUNDLE');
  await expect(page.getByTestId('quote-qty')).toHaveValue('2');
  await page.getByTestId('quote-submit').click();
  await expect(page.getByTestId('billing-message')).toContainText('Quote qte-');
  await expect(page.getByTestId('billing-message')).toContainText('no payment');
  await expect(page.getByTestId('commerce-quotes-table')).toContainText('qte-');
  expect(fixture.orders).toHaveLength(0);
  expect(fixture.quotes).toHaveLength(1);
  expect(fixture.quotes[0].paymentTriggered).toBe(false);
});

test('billing close cycle and reconcile', async ({ page }) => {
  const fixture = createCloudFixture();
  await mockCloudApi(page, fixture);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-billing');
  await page.getByTestId('commerce-tab-cycles').click();
  await page.getByTestId('commerce-close-cycle').click();
  await expect(page.getByTestId('billing-message')).toContainText('Cycle cyc-');
  await expect(page.getByTestId('commerce-cycles-table')).toContainText('cyc-');
  const cycleId = fixture.cycles[0].cycleId as string;
  await page.getByTestId(`reconcile-${cycleId}`).click();
  await expect(page.getByTestId('billing-message')).toContainText('Reconciled');
  expect(fixture.cycles[0].status).toBe('reconciled');
});

test('analytics page shows summary cards', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsFleetAdmin(page);

  await openMenuItem(page, 'organization', 'menu-usage');
  await expect(page.getByRole('heading', { name: 'Analytics', exact: true })).toBeVisible();
  await expect(page.getByText('Sessions (7d)')).toBeVisible();
  await expect(page.getByTestId('analytics-sessions')).toHaveText('5');
  await expect(page.getByTestId('analytics-utilization')).toHaveText('12%');
  await expect(page.getByTestId('analytics-player')).toContainText('Alex Runner');
  await expect(page.getByTestId('analytics-fleet-live')).toHaveCount(0);
  await expect(page.getByTestId('analytics-trend')).toBeVisible();
  await expect(page.getByText('1 → 2 → 3')).toBeVisible();
});

test('SW-060: fleet admin sees live fleet analytics', async ({ page }) => {
  const fixture = createCloudFixture();
  fixture.denyFleetAnalytics = false;
  await mockCloudApi(page, fixture);
  await signInAsFleetAdmin(page);

  await openMenuItem(page, 'organization', 'menu-usage');
  await expect(page.getByTestId('analytics-fleet-live')).toBeVisible();
  await expect(page.getByTestId('analytics-fleet-venue-venue-demo-001')).toBeVisible();
});

test('SW-090: fleet admin acknowledges an analytics alert', async ({ page }) => {
  const fixture = createCloudFixture();
  await mockCloudApi(page, fixture);
  await signInAsFleetAdmin(page);

  await openMenuItem(page, 'organization', 'menu-usage');
  await expect(page.getByTestId('analytics-alert-alert-001')).toBeVisible();
  await expect(page.getByText('Device i1 is offline')).toBeVisible();
  await expect(page.getByTestId('analytics-notifications')).toHaveCount(0);

  await page.getByTestId('ack-alert-alert-001').click();
  await expect(page.getByTestId('analytics-action-message')).toContainText(/Acknowledged|acknowledged/i);
  await expect(page.getByTestId('analytics-alerts-empty')).toBeVisible();
  expect(fixture.alerts.find((a) => a.alertId === 'alert-001')?.status).toBe('acknowledged');
});

test('SW-090: cloud admin sends notifications and sees history', async ({ page }) => {
  const fixture = createCloudFixture();
  await mockCloudApi(page, fixture);
  await signInAsCloudAdmin(page);

  await openMenuItem(page, 'organization', 'menu-usage');
  await expect(page.getByTestId('analytics-alerts')).toHaveCount(0);

  await page.getByTestId('send-session-reminder').click();
  await expect(page.getByTestId('notification-notif-1')).toBeVisible();
  await expect(page.getByTestId('analytics-notifications')).toContainText('session_reminder');
  expect(fixture.notifications.length).toBeGreaterThan(0);

  await page.getByTestId('send-push-reminder').click();
  await expect(page.getByTestId('analytics-notifications')).toContainText('push');
  expect(fixture.notifications.some((n) => n.channel === 'push')).toBeTruthy();
});

test('maintenance records an event for the selected device', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsFleetAdmin(page);

  await openMenuItem(page, 'fleet', 'menu-fleet');
  await expect(page.getByRole('heading', { name: 'Fleet' })).toBeVisible();
  await page.getByTestId('fleet-row-i1').click();
  await page.getByTestId('fleet-tab-maintenance').click();
  await page.getByTestId('record-maintenance').click();
  await page.getByLabel('Description').fill('Belt inspection');
  await page.getByTestId('maintenance-submit').click();
  await expect(page.getByText('Belt inspection')).toBeVisible();
});

test('fleet demo shows Neon Circuit map and financial rollup', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsFleetAdmin(page);

  await openMenuItem(page, 'fleet', 'menu-fleet');
  await expect(page.getByTestId('fleet-map')).toBeVisible();
  await expect(page.getByTestId('fleet-map-unavailable')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Neon Circuit' })).toBeVisible();
  await expect(page.getByTestId('machine-glb-placeholder')).toBeVisible();
  await page.getByTestId('fleet-fleet-horizon-parks').click();
  await expect(page.getByRole('heading', { name: 'Horizon Parks' })).toBeVisible();
  await page.getByTestId('fleet-tab-financial').click();
  await expect(page.getByTestId('device-financials')).toBeVisible();
});

test('TR-OBS-002: a failed cloud call shows its correlation reference', async ({ page }) => {
  await mockCloudApi(page);
  let traceparent = '';
  await page.route('**/api/users', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    traceparent = route.request().headers()['traceparent'] || '';
    return route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: 'Operator data client unavailable',
        message: 'Operator data client unavailable',
        code: 'OPERATOR_DB_UNAVAILABLE',
        correlationId: '4bf92f3577b34da6a3ce929d0e0e4736',
      }),
    });
  });
  await signInAsVenueAdmin(page);
  await openMenuItem(page, 'venue', 'menu-users');
  await expect(page.getByText('Reference: 4bf92f3577b34da6a3ce929d0e0e4736').first()).toBeVisible();
  expect(traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
});
