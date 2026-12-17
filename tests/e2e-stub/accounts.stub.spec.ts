import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { openMenuItem } from '../helpers/menuNav';
import { forwardCloud, resetData, staffCall } from './support';

// FR-SW-SVC-003 / FR-SW-UI-014 / FR-SW-UI-022 on the real cloud code.
test.beforeEach(async ({ page }) => {
  await resetData();
  await forwardCloud(page);
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await expect(page.getByTestId('header-scope')).toBeVisible();
  await openMenuItem(page, 'organization', 'menu-accounts');
});

const accounts = async () => (await staffCall('/operators')).body.operators;

test('a new customer is set up, opened from the header, closed, and reopened', async ({ page }) => {
  await page.getByTestId('accounts-new').click();
  await page.getByTestId('accounts-new-customer').fill('Pickup Fun');
  await page.getByTestId('accounts-new-next').click();
  await page.getByTestId('accounts-new-venue').fill('East Bank');
  await page.getByTestId('accounts-new-venue-type').click();
  await page.getByRole('option', { name: 'Theme park' }).click();
  await page.getByTestId('accounts-new-next').click();
  await page.getByTestId('accounts-new-create').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Created Pickup Fun');

  const stored = (await accounts()).find((o) => o.name === 'Pickup Fun');
  expect(stored.customerName).toBe('Pickup Fun');
  expect(stored.venues).toMatchObject([{ name: 'East Bank', policyProfile: 'theme_park', status: 'active', ownerName: 'Pickup Fun' }]);
  const id = stored.customerId;

  // The header did not move. It can now open the new customer.
  await expect(page.getByTestId('header-scope')).not.toContainText('Pickup Fun');
  await page.getByTestId('header-scope').click();
  await page.getByTestId(`scope-customer-${id}`).click();
  await expect(page.getByTestId('header-scope')).toContainText('Pickup Fun');
  await expect(page.getByTestId('header-scope')).toContainText('East Bank');
  await expect(page.getByRole('button', { name: 'Live Queue', exact: true })).toBeVisible();

  // Closing the open customer closes its venue and account, and moves the header to a customer that is open.
  await page.getByTestId(`accounts-deactivate-${id}`).click();
  await expect(page.getByTestId('accounts-impact')).toContainText('1 active venue');
  await page.getByTestId('accounts-deactivate-confirm').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Deactivated Pickup Fun');
  await expect(page.getByTestId('header-scope')).not.toContainText('Pickup Fun');
  expect((await accounts()).find((o) => o.customerId === id)).toMatchObject({ status: 'deactivated', venues: [{ status: 'deactivated' }] });

  await page.getByTestId('accounts-status-deactivated').click();
  await page.getByTestId(`accounts-reactivate-${id}`).click();
  await expect(page.getByTestId('accounts-message')).toContainText('Reactivated Pickup Fun');
  expect((await accounts()).find((o) => o.customerId === id)).toMatchObject({ status: 'active', venues: [{ status: 'active' }] });
});

test('a venue operated by another customer closes with its owner, and the operating customer keeps access', async ({ page }) => {
  const customer = (await staffCall('/customers', { name: 'Pier Owners' }, 'POST')).body.customer;
  // Added in the administrator's own account, which runs other venues too.
  await staffCall('/venues', { name: 'Old Pier', ownerCustomerId: customer.customerId }, 'POST');
  await page.reload();
  await signInAs(page, 'cloudAdmin', { cloudConsole: true });
  await openMenuItem(page, 'organization', 'menu-accounts');
  await page.getByTestId('accounts-search').fill(customer.name);
  await page.getByTestId(`accounts-toggle-${customer.customerId}`).click();
  await expect(page.getByTestId(`accounts-customer-${customer.customerId}`)).toContainText('Operated by');
  await page.getByTestId(`accounts-deactivate-${customer.customerId}`).click();
  await page.getByTestId('accounts-deactivate-confirm').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Deactivated Pier Owners');
  const own = (await accounts()).find((o) => o.venues.some((v) => v.name === 'Old Pier'));
  expect(own.status).toBe('active');
  expect(own.venues.find((v) => v.name === 'Old Pier').status).toBe('deactivated');
  expect(own.venues.some((v) => v.status === 'active')).toBe(true);
});
