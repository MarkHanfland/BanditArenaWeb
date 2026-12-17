import { expect, test, type Page } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { createCloudFixture, mockCloudApi } from '../helpers/mockApis';
import { openMenuItem } from '../helpers/menuNav';

// FR-SW-UI-014: the header offers what the person can open, and nothing else.
const HOME = 'operator-demo-001';
const SECOND = 'operator-second';
const SECOND_CUSTOMER = 'customer-second';

function fixtureWith(extraVenues: Array<Record<string, any>> = []) {
  const fixture = createCloudFixture();
  const base = fixture.venues[0];
  fixture.venues = [base, ...extraVenues.map((venue) => ({ ...base, ...venue }))];
  fixture.customers = [...fixture.customers, { customerId: SECOND_CUSTOMER, name: 'Second Co', status: 'active' }];
  fixture.operators = [...fixture.operators, { operatorId: SECOND, name: 'Second Co', status: 'active', customerId: SECOND_CUSTOMER }];
  return fixture;
}

const inSecond = [
  { venueId: 'venue-second-1', name: 'Harbor Park', operatorId: SECOND, ownerCustomerId: SECOND_CUSTOMER },
  { venueId: 'venue-second-2', name: 'Summit Park', operatorId: SECOND, ownerCustomerId: SECOND_CUSTOMER },
];

function watchScopes(page: Page) {
  const seen: Array<{ path: string; tenant?: string }> = [];
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith('/api/')) seen.push({ path: url.pathname, tenant: req.headers()['x-bandit-tenant'] });
  });
  return seen;
}

test('one customer and one venue are read-only text', async ({ page }) => {
  await mockCloudApi(page, fixtureWith());
  await signInAs(page, 'frontDesk', { cloudConsole: true });
  await expect(page.getByTestId('header-venue-static')).toHaveText('Bandit Arena Lab');
  await expect(page.getByTestId('header-customer')).toHaveText('Bandit Lab Facilities');
  await expect(page.getByTestId('header-scope')).toHaveCount(0);
});

test('one customer with several venues keeps the customer read-only and offers its open venues', async ({ page }) => {
  await mockCloudApi(page, fixtureWith([
    { venueId: 'venue-two', name: 'Riverside' }, { venueId: 'venue-closed', name: 'Old Mill', status: 'deactivated' },
  ]));
  await signInAs(page, 'accountOwner', { cloudConsole: true });
  const control = page.getByTestId('header-scope');
  await expect(control).toContainText('Bandit Arena Lab');
  await expect(control.getByTestId('header-customer')).toHaveCount(0);
  await expect(page.getByTestId('header-customer')).toBeVisible();

  await control.click();
  await expect(page.locator('[data-testid^="scope-customer-"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="scope-venue-"]')).toHaveCount(2);
  await page.getByTestId('scope-venue-venue-two').click();
  await expect(control).toContainText('Riverside');
});

test('a Billing Admin sees the customer and no venue', async ({ page }) => {
  await mockCloudApi(page, fixtureWith([{ venueId: 'venue-two', name: 'Riverside' }]));
  await signInAs(page, 'billingAdmin', { cloudConsole: true });
  await expect(page.getByTestId('header-customer')).toBeVisible();
  await expect(page.getByTestId('header-scope')).toHaveCount(0);
  await expect(page.getByTestId('header-venue-static')).toHaveCount(0);
});

test('a role that may not list venues still sees the venue it is assigned to, read-only', async ({ page }) => {
  await mockCloudApi(page, fixtureWith());
  await page.route('**/api/venues', (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'Requires operator', code: 'ROLE_REQUIRED' }),
  }));
  await signInAs(page, 'instructor', { cloudConsole: true });
  await expect(page.getByTestId('header-venue-static')).toHaveText('Bandit Arena Lab');
  await expect(page.getByTestId('header-scope')).toHaveCount(0);
});

test('staff of two customers switch both together, and no request mixes them', async ({ page }) => {
  const fixture = fixtureWith(inSecond);
  fixture.myAccounts = [
    { operatorId: HOME, name: 'Home account', venues: [fixture.venues[0]] },
    { operatorId: SECOND, name: 'Second account', venues: [fixture.venues[1]] },
  ];
  await mockCloudApi(page, fixture);
  const seen = watchScopes(page);
  await signInAs(page, 'frontDesk', { cloudConsole: true });
  const control = page.getByTestId('header-scope');
  await expect(control).toContainText('Bandit Lab Facilities');
  await control.click();
  await page.getByTestId(`scope-customer-${SECOND_CUSTOMER}`).click();
  await expect(control).toContainText('Second Co');
  await expect(control).toContainText('Harbor Park');
  await expect.poll(() => seen.some((r) => r.path.includes('venue-second-1') && r.tenant === SECOND)).toBe(true);

  // A request for one customer's venue never goes to the other's account.
  expect(seen.filter((r) => r.path.includes('venue-demo-001') && r.tenant === SECOND)).toEqual([]);
  expect(seen.filter((r) => r.path.includes('venue-second') && r.tenant !== SECOND)).toEqual([]);
});

test('a Cloud Administrator finds a venue of another customer, and it is opened first after the next sign-in', async ({ page }) => {
  await mockCloudApi(page, fixtureWith([...inSecond, ...Array.from({ length: 6 }, (_, i) => ({ venueId: `venue-more-${i}`, name: `More ${i}` }))]));
  const seen = watchScopes(page);
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  const control = page.getByTestId('header-scope');
  await control.click();
  await page.getByTestId('header-scope-search').fill('summit');
  await expect(page.locator('[data-testid^="scope-venue-"]')).toHaveCount(1);
  await page.getByTestId('header-scope-search').press('Enter');
  await expect(control).toContainText('Summit Park');
  // The customer and venue names say where the administrator is working, so the header adds no marker.
  await expect(page.getByTestId('header-scope-bar')).not.toContainText(/Platform Admin|Profile/);

  await control.click();
  await expect(page.getByTestId('scope-recent-venue-demo-001')).toBeVisible();
  await page.keyboard.press('Escape');

  seen.length = 0;
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await expect(control).toContainText('Summit Park');
  expect(seen.filter((r) => r.path === '/api/venues').map((r) => r.tenant)).toEqual([SECOND]);
  expect(seen.filter((r) => r.path.includes('venue-demo-001'))).toEqual([]);
});

test('a customer that cannot be opened leaves the open one in place and says so', async ({ page }) => {
  await mockCloudApi(page, fixtureWith(inSecond));
  await page.route('**/api/venues', (route) => (route.request().headers()['x-bandit-tenant'] === SECOND
    ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Unavailable' }) })
    : route.fallback()));
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await page.getByTestId('header-scope').click();
  await page.getByTestId(`scope-customer-${SECOND_CUSTOMER}`).click();
  await expect(page.getByTestId('header-scope-error')).toContainText('Second Co could not be opened');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('header-scope')).toContainText('Bandit Arena Lab');
});

test('choosing another venue keeps the open screen', async ({ page }) => {
  await mockCloudApi(page, fixtureWith([{ venueId: 'venue-two', name: 'Riverside' }]));
  await signInAs(page, 'accountOwner', { cloudConsole: true });
  await openMenuItem(page, 'organization', 'menu-staff');
  await expect(page.getByTestId('staff-assign')).toBeVisible();
  await page.getByTestId('header-scope').click();
  await page.getByTestId('scope-venue-venue-two').click();
  await expect(page.getByTestId('header-scope')).toContainText('Riverside');
  await expect(page.getByTestId('staff-assign')).toBeVisible();
});

test('a venue run by someone else is listed under its owner, and the pages follow whoever runs it', async ({ page }) => {
  // Second Co runs a venue that Bandit Lab Facilities owns.
  await mockCloudApi(page, fixtureWith([...inSecond, { venueId: 'venue-shared', name: 'Atrium', operatorId: SECOND }]));
  const seen = watchScopes(page);
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  const control = page.getByTestId('header-scope');
  await control.click();
  await expect(page.getByTestId('header-scope-panel')).not.toContainText('Operator');
  await page.getByTestId('scope-venue-venue-shared').click();
  await expect(control).toContainText('Bandit Lab Facilities');
  await expect(control).toContainText('Atrium');

  seen.length = 0;
  await openMenuItem(page, 'organization', 'menu-staff');
  await expect(page.getByTestId('staff-customer')).toHaveText('Atrium is operated by Second Co. These are the staff of Second Co.');
  expect(seen.filter((r) => r.path === '/api/role-bindings').every((r) => r.tenant === SECOND)).toBe(true);

  // The other customer does not list it.
  await control.click();
  await page.getByTestId(`scope-customer-${SECOND_CUSTOMER}`).click();
  await expect(control).toContainText('Harbor Park');
  await expect(page.getByTestId('staff-customer')).toHaveText('Customer: Second Co');
  await control.click();
  await expect(page.locator('[data-testid^="scope-venue-"]')).toHaveCount(2);
});

test('venues without an owner are offered to a Cloud Administrator under No customer assigned', async ({ page }) => {
  await mockCloudApi(page, fixtureWith([...inSecond, { venueId: 'venue-loose', name: 'Loose Hall', operatorId: SECOND, ownerCustomerId: null, ownerOrgId: null }]));
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await page.getByTestId('header-scope').click();
  await page.getByTestId('scope-customer-unassigned').click();
  await expect(page.getByTestId('header-scope')).toContainText('No customer assigned');
  await expect(page.getByTestId('header-scope')).toContainText('Loose Hall');
});

for (const width of [820, 1280, 390]) {
  test(`long names stay on one line at ${width} pixels`, async ({ page }) => {
    const fixture = fixtureWith();
    fixture.customers[0] = { ...fixture.customers[0], name: 'International Indoor Entertainment Holdings of North America' };
    fixture.venues[0] = { ...fixture.venues[0], name: 'The Grand Riverside Indoor Adventure Center and Arena' };
    await mockCloudApi(page, fixture);
    await page.setViewportSize({ width, height: 900 });
    await signInAs(page, 'cloudAdmin', { cloudConsole: true });
    const bar = page.getByTestId('header-scope-bar');
    await expect(page.getByTestId('header-scope')).toBeVisible();
    const box = (await bar.boundingBox())!;
    expect(box.height).toBeLessThanOrEqual(48);
    for (const id of ['header-customer', 'header-venue-name']) {
      expect((await page.getByTestId(id).boundingBox())!.width).toBeLessThanOrEqual(200);
    }
    const control = (await page.getByTestId('header-scope').boundingBox())!;
    expect(control.x + control.width).toBeLessThanOrEqual(width);
    expect(control.height).toBeGreaterThanOrEqual(44);
    if (process.env.SHOT_DIR) {
      await page.getByTestId('header-scope').click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${process.env.SHOT_DIR}/scope-${width}.png` });
    }
  });
}
