import { expect, test } from '@playwright/test';
import { signInAs, signInAsVenueAdmin } from '../helpers/auth';
import { createCloudFixture, mockCloudApi } from '../helpers/mockApis';
import { openMenuItem } from '../helpers/menuNav';

const HOME = 'customer-demo-001';
const SECOND = 'customer-second';
const SECOND_ACCOUNT = 'operator-second';

function twoCustomers() {
  const fixture = createCloudFixture();
  fixture.customers = [...fixture.customers, { customerId: SECOND, name: 'Second Co', status: 'active', billingEmail: 'bills@second.example' }];
  fixture.operators = [...fixture.operators, { operatorId: SECOND_ACCOUNT, name: 'Second Co', status: 'active', customerId: SECOND, timezone: 'America/Denver' }];
  fixture.venues = [...fixture.venues, { ...fixture.venues[0], venueId: 'venue-second-1', name: 'Harbor Park', operatorId: SECOND_ACCOUNT, ownerCustomerId: SECOND, ownerOrgId: null }];
  return fixture;
}

async function openAccounts(page, fixture = twoCustomers()) {
  await mockCloudApi(page, fixture);
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await openMenuItem(page, 'organization', 'menu-accounts');
  await expect(page.getByRole('heading', { name: 'Customers & Venues' })).toBeVisible();
  await expect(page.getByTestId(`accounts-customer-${SECOND}`)).toBeVisible();
  return fixture;
}

test('SVC-003: one search finds a customer by its name or venue', async ({ page }) => {
  await openAccounts(page);
  await page.getByTestId('accounts-search').fill('harbor');
  await expect(page.locator('[data-testid^="accounts-customer-"]')).toHaveCount(1);
  await expect(page.getByTestId(`accounts-customer-${SECOND}`)).toContainText('Matches venue: Harbor Park');
  await page.getByTestId('accounts-search').fill('bandit lab facilities');
  await expect(page.getByTestId(`accounts-customer-${HOME}`)).toBeVisible();
  await expect(page.getByTestId(`accounts-customer-${SECOND}`)).toHaveCount(0);
});

test('SVC-003: an edit of a venue goes to its own account, and sends only what changed', async ({ page }) => {
  await openAccounts(page);
  await page.getByTestId(`accounts-toggle-${SECOND}`).click();
  await page.getByTestId('accounts-edit-venue-second-1').click();
  await page.getByTestId('accounts-edit-name').fill('Harbor Pier');
  const saved = page.waitForRequest((request) => request.method() === 'PATCH' && request.url().includes('/venues/venue-second-1'));
  await page.getByTestId('accounts-save').click();
  const request = await saved;
  expect(request.postDataJSON()).toEqual({ name: 'Harbor Pier' });
  expect(request.headers()['x-bandit-tenant']).toBe(SECOND_ACCOUNT);
  await expect(page.getByTestId('accounts-message')).toContainText('Saved Harbor Pier');
});

test('SVC-003: a new venue belongs to the open customer and goes to its account', async ({ page }) => {
  await openAccounts(page);
  await page.getByTestId(`accounts-toggle-${SECOND}`).click();
  await page.getByTestId(`accounts-add-venue-${SECOND}`).click();
  await expect(page.getByRole('heading', { name: 'Add a venue to Second Co' })).toBeVisible();
  await expect(page.getByTestId('accounts-operated-by')).toHaveValue('Second Co');
  await page.getByTestId('accounts-edit-name').fill('Cockrill Bend');
  const created = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/venues'));
  await page.getByTestId('accounts-save').click();
  const request = await created;
  expect(request.headers()['x-bandit-tenant']).toBe(SECOND_ACCOUNT);
  expect(request.postDataJSON()).toMatchObject({ name: 'Cockrill Bend', ownerCustomerId: SECOND, policyProfile: 'booking', timezone: 'America/Denver' });
  await expect(page.getByTestId(`accounts-customer-${SECOND}`)).toContainText('Cockrill Bend');
  await expect(page.getByTestId(`accounts-customer-${SECOND}`)).not.toContainText('Operated by');
});

test('SVC-003: another customer can operate a new venue, and closing the owner leaves that customer open', async ({ page }) => {
  const fixture = await openAccounts(page);
  await page.getByTestId(`accounts-toggle-${SECOND}`).click();
  await page.getByTestId(`accounts-add-venue-${SECOND}`).click();
  await page.getByTestId('accounts-edit-name').fill('Atrium');
  await page.getByTestId('accounts-operated-by').click();
  await page.getByRole('option', { name: 'Bandit Lab Facilities' }).click();
  const created = page.waitForRequest((request) => request.method() === 'POST' && request.url().endsWith('/venues'));
  await page.getByTestId('accounts-save').click();
  const request = await created;
  // The administrator's own account needs no header.
  expect(request.headers()['x-bandit-tenant'] || 'operator-demo-001').toBe('operator-demo-001');
  expect(request.postDataJSON().ownerCustomerId).toBe(SECOND);
  await expect(page.getByTestId(`accounts-customer-${SECOND}`)).toContainText('Operated by Bandit Lab Facilities');

  await page.getByTestId(`accounts-deactivate-${SECOND}`).click();
  await page.getByTestId('accounts-deactivate-confirm').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Deactivated Second Co');
  expect(fixture.operators.find((o) => o.operatorId === 'operator-demo-001')?.status).toBe('active');
  await expect(page.getByTestId(`accounts-customer-${HOME}`)).toBeVisible();
});

test('SVC-003: a customer without an account gets one with its first venue, once', async ({ page }) => {
  const fixture = twoCustomers();
  fixture.customers.push({ customerId: 'customer-bare', name: 'Bare Hall', status: 'active' });
  await openAccounts(page, fixture);
  let refuse = true;
  await page.route('**/api/venues', (route) => {
    if (route.request().method() !== 'POST' || !refuse) return route.fallback();
    refuse = false;
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Try later' }) });
  });
  await page.getByTestId('accounts-toggle-customer-bare').click();
  await page.getByTestId('accounts-add-venue-customer-bare').click();
  await page.getByTestId('accounts-edit-name').fill('First Hall');
  await page.getByTestId('accounts-save').click();
  await expect(page.getByTestId('accounts-record-dialog')).toContainText('Try later');
  await page.getByTestId('accounts-save').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Added First Hall to Bare Hall');
  const made = fixture.operators.filter((o) => o.customerId === 'customer-bare');
  expect(made).toHaveLength(1);
  expect(fixture.venues.find((v) => v.name === 'First Hall')?.operatorId).toBe(made[0].operatorId);
});

test('SVC-003: deactivating a customer says what closes, closes its venues and account, and can be undone', async ({ page }) => {
  const fixture = await openAccounts(page);
  const state = () => [
    fixture.customers.find((c) => c.customerId === SECOND)?.status,
    fixture.operators.find((o) => o.operatorId === SECOND_ACCOUNT)?.status,
    fixture.venues.find((v) => v.venueId === 'venue-second-1')?.status,
  ];
  await page.getByTestId(`accounts-toggle-${SECOND}`).click();
  await page.getByTestId(`accounts-deactivate-${SECOND}`).click();
  const dialog = page.getByTestId('accounts-deactivate-dialog');
  await expect(dialog).toContainText('Second Co and its venues close, and all of its staff lose access at once');
  await expect(page.getByTestId('accounts-impact')).toContainText('1 active venue');
  await expect(page.getByTestId('accounts-impact')).toContainText('3 upcoming bookings');
  await expect(page.getByTestId('accounts-impact-note')).toContainText('cancelled and refunded in full, and the players are told');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(state()).toEqual(['active', 'active', 'active']);

  await page.getByTestId(`accounts-deactivate-${SECOND}`).click();
  await page.getByTestId('accounts-deactivate-confirm').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Deactivated Second Co');
  expect(state()).toEqual(['deactivated', 'deactivated', 'deactivated']);
  await expect(page.getByTestId(`accounts-customer-${SECOND}`)).toHaveCount(0);

  await page.getByTestId('accounts-status-deactivated').click();
  await page.getByTestId(`accounts-reactivate-${SECOND}`).click();
  await expect(page.getByTestId('accounts-message')).toContainText('Reactivated Second Co');
  expect(state()).toEqual(['active', 'active', 'active']);
});

test('SVC-003: the own customer stays open; a venue can be closed and reopened', async ({ page }) => {
  await openAccounts(page);
  await page.getByTestId(`accounts-toggle-${HOME}`).click();
  await expect(page.getByTestId(`accounts-deactivate-${HOME}`)).toBeDisabled();
  await page.getByTestId('accounts-deactivate-venue-demo-001').click();
  await page.getByTestId('accounts-deactivate-confirm').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Deactivated Bandit Arena Lab');
  await page.getByTestId('accounts-reactivate-venue-demo-001').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Reactivated Bandit Arena Lab');
});

test('SVC-003: a venue with no customer is listed apart, and can be given one', async ({ page }) => {
  const fixture = twoCustomers();
  fixture.venues.push({ ...fixture.venues[0], venueId: 'venue-loose', name: 'Loose Hall', operatorId: SECOND_ACCOUNT, ownerCustomerId: null, ownerOrgId: null } as any);
  await openAccounts(page, fixture);
  await page.getByTestId('accounts-toggle-unassigned').click();
  await page.getByTestId('accounts-edit-venue-loose').click();
  await expect(page.getByTestId('accounts-owner-customer')).toHaveValue('');
  await page.getByTestId('accounts-owner-customer').click();
  await page.getByRole('option', { name: 'Second Co' }).click();
  await page.getByTestId('accounts-save').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Saved Loose Hall');
  await expect(page.getByTestId('accounts-customer-unassigned')).toHaveCount(0);
});

test('UI-022: New customer creates the customer, venue, and invitation, and a retry creates nothing twice', async ({ page }) => {
  const fixture = await openAccounts(page);
  let refuse = true;
  await page.route('**/api/venues', (route) => {
    if (route.request().method() !== 'POST' || !refuse) return route.fallback();
    refuse = false;
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Try later' }) });
  });
  await page.getByTestId('accounts-new').click();
  await page.getByTestId('accounts-new-customer').fill('Nashville Pickup');
  await page.getByTestId('accounts-new-next').click();
  await page.getByTestId('accounts-new-venue').fill('East Bank');
  await page.getByTestId('accounts-new-next').click();
  await page.getByTestId('accounts-new-owner').fill('owner@pickup.example');
  await page.getByTestId('accounts-new-create').click();

  await expect(page.getByTestId('accounts-new-error')).toContainText('The venue was not created. Try later');
  await page.getByTestId('accounts-new-next').click();
  await page.getByTestId('accounts-new-create').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Created Nashville Pickup. An invitation was sent to owner@pickup.example');
  const customers = fixture.customers.filter((c) => c.name === 'Nashville Pickup');
  expect(customers).toHaveLength(1);
  const made = fixture.operators.filter((o) => o.name === 'Nashville Pickup');
  expect(made).toHaveLength(1);
  expect(made[0].customerId).toBe(customers[0].customerId);
  expect(fixture.venues.find((v) => v.name === 'East Bank')).toMatchObject({ operatorId: made[0].operatorId, ownerCustomerId: customers[0].customerId });
  expect(fixture.staffInvitations[0]).toMatchObject({ role: 'account-owner', scopeType: 'tenant', scopeId: made[0].operatorId });
  // The new customer is listed and open, and the header did not move.
  await expect(page.getByTestId(`accounts-customer-${customers[0].customerId}`)).toContainText('East Bank');
  await expect(page.getByTestId('header-scope')).toContainText('Bandit Arena Lab');
});

test('UI-022: Open in Console moves the header to that venue', async ({ page }) => {
  await openAccounts(page);
  await page.getByTestId(`accounts-toggle-${SECOND}`).click();
  await page.getByTestId('accounts-open-venue-second-1').click();
  await expect(page.getByTestId('header-scope')).toContainText('Harbor Park');
  await expect(page.getByTestId('venue-banner')).toContainText('Harbor Park');
});

test('UI-022: a list that fails to load is not shown as empty', async ({ page }) => {
  await mockCloudApi(page, twoCustomers());
  let refuse = false;
  await page.route(/\/api\/(operators|customers)$/, (route) => (refuse
    ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Unavailable' }) })
    : route.fallback()));
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await expect(page.getByTestId('header-scope')).toBeVisible();
  refuse = true;
  await openMenuItem(page, 'organization', 'menu-accounts');
  await expect(page.getByTestId('accounts-list-error')).toBeVisible();
  await expect(page.getByText('No customers yet.')).toHaveCount(0);
  refuse = false;
  await page.getByTestId('accounts-list-error').getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId(`accounts-customer-${SECOND}`)).toBeVisible();
});

for (const width of [820, 390]) {
  test(`UI-019: every admin action is on screen at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await mockCloudApi(page, twoCustomers());
    await signInAs(page, 'cloudAdmin', { cloudConsole: true });
    if (width < 900) await page.getByTestId('console-nav-toggle').click();
    await openMenuItem(page, 'organization', 'menu-accounts');
    await page.getByTestId(`accounts-toggle-${SECOND}`).click();
    for (const id of ['accounts-edit-venue-second-1', 'accounts-deactivate-venue-second-1', `accounts-deactivate-${SECOND}`]) {
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await page.waitForTimeout(process.env.SHOT_DIR ? 500 : 0);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/accounts-${width}.png` });
  });
}

test('SW-052 / AUTH-010: venue admin does not see Customers & Venues', async ({ page }) => {
  await mockCloudApi(page);
  await signInAsVenueAdmin(page);
  await expect(page.getByTestId('menu-group-toggle-business')).toHaveCount(0);
  await expect(page.getByTestId('menu-accounts')).toHaveCount(0);
});
