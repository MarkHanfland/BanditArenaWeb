import { expect, test } from '@playwright/test';
import { signInAs, signInAsCloudAdmin } from '../helpers/auth';
import { createCloudFixture, mockCloudApi } from '../helpers/mockApis';
import { openMenuItem } from '../helpers/menuNav';

const item = (bindingId: string, principal: string, role: string, decision: string | null) => ({
  bindingId, principal, role, scopeType: 'tenant', scopeId: 'operator-demo-001', lastSignIn: null, flagged: true, decision,
});

// FR-SW-AUTH-016: roles suspended by a lapsed review can be confirmed here to bring them back.
test('an Account Owner confirms and removes roles in a lapsed access review', async ({ page }) => {
  const fixture = createCloudFixture();
  fixture.accessReviews = [{
    reviewId: 'rev-1', status: 'closed_with_suspensions', openedAt: '2026-12-01T12:00:00Z', dueAt: '2026-12-15T12:00:00Z',
    suspended: 2, kept: 1, total: 3,
    items: [
      item('b1', 'kept@example.com', 'account-owner', 'kept'),
      item('b2', 'billing@example.com', 'billing-admin', 'suspended'),
      item('b3', 'left@example.com', 'billing-admin', 'suspended'),
    ],
  }];
  await mockCloudApi(page, fixture);
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAs(page, 'accountOwner');
  await openMenuItem(page, 'organization', 'menu-staff');

  await expect(page.getByTestId('access-review-summary')).toContainText('3 roles not confirmed');
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/review-desktop.png` : test.info().outputPath('d.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/review-phone.png` : test.info().outputPath('p.png'), fullPage: true });

  await page.getByTestId('access-review-item-b2').getByRole('button', { name: 'Confirm and restore' }).click();
  await expect(page.getByTestId('access-review-item-b2')).toHaveCount(0);
  await page.getByTestId('access-review-item-b3').getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Remove role' }).click();
  await expect(page.getByTestId('access-review-item-b3')).toHaveCount(0);
  await page.getByTestId('access-review-item-b1').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByTestId('access-review-summary')).toContainText('No review is open');
});

test('a Venue Administrator does not see the access review', async ({ page }) => {
  await mockCloudApi(page);
  await signInAs(page, 'venueAdmin');
  await openMenuItem(page, 'organization', 'menu-staff');
  await expect(page.getByTestId('staff-assign')).toBeVisible();
  await expect(page.getByTestId('access-review')).toHaveCount(0);
});

// FR-SW-SVC-016: a customer whose account was closed can be opened again.
test('a Cloud Administrator reactivates a customer whose account is closed', async ({ page }) => {
  const fixture = createCloudFixture();
  fixture.customers = [...fixture.customers, { customerId: 'customer-closed', name: 'Closed Co', status: 'active' }];
  fixture.operators = [...fixture.operators, { ...fixture.operators[0], operatorId: 'operator-closed', customerId: 'customer-closed', name: 'Closed Co', status: 'deactivated' }];
  await mockCloudApi(page, fixture);
  await signInAsCloudAdmin(page);
  await openMenuItem(page, 'organization', 'menu-accounts');
  await page.getByTestId('accounts-status-deactivated').click();
  await page.getByTestId('accounts-toggle-customer-closed').click();
  await page.getByTestId('accounts-reactivate-customer-closed').click();
  await expect(page.getByTestId('accounts-message')).toContainText('Reactivated Closed Co');
  await expect(page.getByTestId('accounts-reactivate-customer-closed')).toHaveCount(0);
});
