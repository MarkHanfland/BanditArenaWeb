import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { createCloudFixture, mockCloudApi } from '../helpers/mockApis';
import { openMenuItem } from '../helpers/menuNav';

const TENANT = 'operator-demo-001';
const role = (principal: string, name: string, scopeType = 'tenant', scopeId = TENANT) => ({
  bindingId: `${principal}-${name}`, principal, role: name, scopeType, scopeId,
});

async function openStaff(page, fixture, who: 'accountOwner' | 'venueAdmin' = 'accountOwner') {
  await mockCloudApi(page, fixture);
  await signInAs(page, who);
  await openMenuItem(page, 'organization', 'menu-staff');
  await expect(page.getByTestId('staff-assign')).toBeVisible();
}

function staffed() {
  const fixture = createCloudFixture();
  fixture.roleBindings = [
    role('owner@example.com', 'account-owner'),
    role('desk@example.com', 'front-desk', 'site', 'venue-demo-001'),
  ];
  return fixture;
}

// FR-SW-AUTH-018
test('suspend keeps the roles, restore gives them back, and the last owner is protected', async ({ page }) => {
  const fixture = staffed();
  await openStaff(page, fixture);

  await page.getByRole('button', { name: 'Actions for owner@example.com' }).click();
  await expect(page.getByRole('menuitem', { name: 'Suspend sign-in' })).toBeDisabled();
  await expect(page.getByRole('menuitem', { name: 'Remove from staff' })).toBeDisabled();
  await page.keyboard.press('Escape');

  const row = page.getByTestId('staff-person-desk@example.com');
  await page.getByRole('button', { name: 'Actions for desk@example.com' }).click();
  await page.getByRole('menuitem', { name: 'Suspend sign-in' }).click();
  await expect(page.getByRole('dialog')).toContainText('Suspend sign-in for desk@example.com?');
  await page.getByRole('button', { name: 'Suspend sign-in' }).click();
  await expect(row).toContainText('Suspended');
  await expect(row).toContainText('Front Desk');

  await page.getByRole('button', { name: 'Actions for desk@example.com' }).click();
  await page.getByRole('menuitem', { name: 'Restore sign-in' }).click();
  await page.getByRole('button', { name: 'Restore sign-in' }).click();
  await expect(page.getByTestId('staff-message')).toContainText('can sign in again');
  await expect(row).not.toContainText('Suspended');
});

// FR-SW-AUTH-014
test('an Account Owner removes a person, with emergency blocking only when chosen', async ({ page }) => {
  const fixture = staffed();
  fixture.roleBindings.push(role('bad@example.com', 'venue-admin', 'site', 'venue-demo-001'));
  await openStaff(page, fixture);
  for (const [person, emergency] of [['desk@example.com', false], ['bad@example.com', true]] as const) {
    await page.getByRole('button', { name: `Actions for ${person}` }).click();
    await page.getByRole('menuitem', { name: 'Remove from staff' }).click();
    if (emergency) await page.getByTestId('staff-remove-emergency').check();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.getByTestId(`staff-person-${person}`)).toHaveCount(0);
  }
  expect(fixture.removedStaff).toEqual([
    { principal: 'desk@example.com', emergency: false },
    { principal: 'bad@example.com', emergency: true },
  ]);
});

// FR-SW-AUTH-013
test('a role is revoked, and an invitation is sent again or revoked', async ({ page }) => {
  const fixture = staffed();
  fixture.staffInvitations = [{
    inviteId: 'inv-9', email: 'late@example.com', role: 'front-desk', scopeType: 'site', scopeId: 'venue-demo-001',
    status: 'pending', expiresAt: '2026-01-01T00:00:00Z',
  }];
  await openStaff(page, fixture);
  await expect(page.getByTestId('staff-pending')).toContainText('Expired');
  await page.getByRole('button', { name: 'Resend the invitation for late@example.com' }).click();
  await expect(page.getByTestId('staff-message')).toContainText('The earlier link no longer works');
  await expect(page.getByTestId('staff-pending')).toContainText('Expires in 7 days');
  await page.getByRole('button', { name: 'Revoke the invitation for late@example.com' }).click();
  await expect(page.getByTestId('staff-pending')).toContainText('Pending invitations (0)');

  await page.getByTestId('staff-person-desk@example.com').getByTestId('CancelIcon').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByTestId('staff-person-desk@example.com')).toHaveCount(0);
});

test('a Venue Administrator cannot suspend someone who also works outside the venue, or remove anyone', async ({ page }) => {
  const fixture = staffed();
  fixture.roleBindings = [
    role('here@example.com', 'front-desk', 'site', 'venue-demo-001'),
    role('both@example.com', 'front-desk', 'site', 'venue-demo-001'),
  ];
  fixture.rolesElsewhere = ['both@example.com'];
  await mockCloudApi(page, fixture);
  await page.route('**/api/role-bindings/me', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ bindings: [role('me', 'venue-admin', 'site', 'venue-demo-001')], tenants: [TENANT] }),
  }));
  await signInAs(page, 'venueAdmin');
  await openMenuItem(page, 'organization', 'menu-staff');
  await expect(page.getByRole('button', { name: 'Actions for both@example.com' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Actions for here@example.com' }).click();
  await expect(page.getByRole('menuitem', { name: 'Suspend sign-in' })).toBeEnabled();
  await expect(page.getByRole('menuitem', { name: 'Remove from staff' })).toHaveCount(0);
});

test('an invitation link is kept through sign-in and accepted once', async ({ page }) => {
  const fixture = createCloudFixture();
  await mockCloudApi(page, fixture);
  await page.goto('/accept-invite?token=good-token');
  await signInAs(page, 'frontDesk');
  await expect(page.getByRole('heading', { name: 'Accept invitation' })).toBeVisible();
  await page.getByTestId('staff-invite-accept').click();
  await expect(page.getByTestId('staff-invite-message')).toContainText('Invitation accepted');
  expect(fixture.acceptedInvites).toEqual(['good-token']);
});

// FR-SW-AUTH-016
test('a Cloud Administrator sees access review completion for every customer', async ({ page }) => {
  const fixture = createCloudFixture();
  fixture.reviewCompletion = [{
    tenantId: fixture.operators[0].operatorId, name: 'Demo', exempt: false, state: 'overdue',
    review: { status: 'open', dueAt: '2026-12-01T12:00:00Z', total: 4, confirmed: 1, removed: 0 },
  }];
  await mockCloudApi(page, fixture);
  await signInAs(page, 'cloudAdmin');
  await openMenuItem(page, 'organization', 'menu-accounts');
  await page.getByTestId('accounts-toggle-customer-demo-001').click();
  await expect(page.getByTestId('accounts-review-customer-demo-001')).toContainText('3 left');
});
