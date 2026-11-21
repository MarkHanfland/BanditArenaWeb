import { expect, test } from '@playwright/test';
import { resolveE2eAdminUser } from '../helpers/auth';
import { expandAllMenuGroups } from '../helpers/menuNav';
import { mockConsoleApis } from '../helpers/mockApis';

type RoleCase = {
  roleId: 'operator' | 'technician' | 'venueAdmin' | 'fleetAdmin' | 'cloudAdmin' | 'accountOwner' | 'billingAdmin' | 'frontDesk' | 'orgAdmin' | 'instructor' | 'support';
  expected: string[];
  expectedDisabled: string[];
  notExpected: string[];
};

// Cloud menus follow FR-SW-AUTH-010 and the venue / fleet / organization console levels.
const roleCases: RoleCase[] = [
  {
    roleId: 'operator',
    expected: ['menu-venue', 'menu-group-venue'],
    expectedDisabled: [],
    notExpected: [
      'menu-dashboard',
      'menu-treadmill',
      'menu-users',
      'menu-fleet',
      'menu-billing',
      'menu-media',
      'menu-staff',
      'menu-sessions',
      'menu-group-fleet',
      'menu-group-organization',
    ],
  },
  {
    roleId: 'technician',
    expected: ['menu-group-fleet', 'menu-support'],
    expectedDisabled: ['menu-diagnostics'],
    notExpected: [
      'menu-dashboard',
      'menu-fleet',
      'menu-media',
      'menu-usage',
      'menu-billing',
      'menu-users',
      'menu-group-venue',
      'menu-group-organization',
    ],
  },
  {
    roleId: 'venueAdmin',
    expected: [
      'menu-venue',
      'menu-media',
      'menu-users',
      'menu-reservations',
      'menu-staff',
      'menu-sessions',
      'menu-incidents',
      'menu-group-venue',
    ],
    expectedDisabled: ['menu-notifications', 'menu-media-uploads', 'menu-session-recordings', 'menu-cohorts'],
    notExpected: [
      'menu-fleet',
      'menu-usage',
      'menu-billing',
      'menu-accounts',
      'menu-service-logs',
      'menu-onboarding',
      'menu-dashboard',
      'menu-group-fleet',
      'menu-group-organization',
    ],
  },
  {
    roleId: 'fleetAdmin',
    expected: [
      'menu-fleet',
      'menu-usage',
      'menu-billing',
      'menu-service-logs',
      'menu-group-fleet',
      'menu-group-organization',
      'menu-support',
      'sidebar-venue-prompt',
    ],
    expectedDisabled: ['menu-firmware', 'menu-diagnostics'],
    notExpected: [
      'menu-users',
      'menu-sessions',
      'menu-media',
      'menu-staff',
      'menu-accounts',
      'menu-reservations',
      'menu-audit',
      'menu-onboarding',
      'menu-venue',
      'menu-venue-hours',
      'menu-group-venue',
      'menu-roles',
    ],
  },
  {
    roleId: 'cloudAdmin',
    expected: [
      'menu-venue',
      'menu-users',
      'menu-sessions',
      'menu-incidents',
      'menu-media',
      'menu-billing',
      'menu-accounts',
      'menu-usage',
      'menu-service-logs',
      'menu-group-venue',
      'menu-group-organization',
    ],
    expectedDisabled: ['menu-subscriptions', 'menu-roles', 'menu-audit'],
    notExpected: ['menu-fleet', 'menu-group-fleet', 'menu-onboarding'],
  },
  {
    roleId: 'accountOwner',
    expected: [
      'menu-venue', 'menu-onboarding', 'menu-users', 'menu-reservations', 'menu-staff', 'menu-sessions', 'menu-incidents', 'menu-media',
      'menu-billing', 'menu-usage', 'menu-group-venue', 'menu-group-organization',
    ],
    expectedDisabled: ['menu-audit', 'menu-cohorts', 'menu-notifications'],
    notExpected: ['menu-dashboard', 'menu-fleet', 'menu-accounts', 'menu-service-logs', 'menu-group-fleet'],
  },
  {
    roleId: 'billingAdmin',
    expected: ['menu-billing', 'menu-group-organization'],
    expectedDisabled: [],
    notExpected: ['menu-dashboard', 'menu-users', 'menu-reservations', 'menu-staff', 'menu-fleet', 'menu-accounts', 'menu-group-venue'],
  },
  {
    roleId: 'frontDesk',
    expected: ['menu-reservations', 'menu-users', 'menu-incidents', 'menu-group-venue'],
    expectedDisabled: [],
    notExpected: ['menu-dashboard', 'menu-venue', 'menu-staff', 'menu-sessions', 'menu-billing', 'menu-media', 'menu-fleet', 'menu-onboarding', 'menu-group-organization', 'menu-group-fleet'],
  },
  {
    roleId: 'orgAdmin',
    expected: ['menu-organizations', 'menu-group-organization'],
    expectedDisabled: ['menu-organizations'],
    notExpected: ['menu-dashboard', 'menu-users', 'menu-reservations', 'menu-billing', 'menu-fleet', 'menu-group-venue'],
  },
  {
    roleId: 'instructor',
    expected: ['menu-cohorts', 'menu-group-venue'],
    expectedDisabled: ['menu-cohorts'],
    notExpected: ['menu-dashboard', 'menu-users', 'menu-reservations', 'menu-staff', 'menu-billing', 'menu-fleet'],
  },
  {
    roleId: 'support',
    expected: [],
    expectedDisabled: [],
    notExpected: ['menu-dashboard', 'menu-users', 'menu-reservations', 'menu-fleet', 'menu-billing', 'menu-group-venue'],
  },
];

for (const roleCase of roleCases) {
  test(`renders the correct pillar menu for ${roleCase.roleId}`, async ({ page }) => {
    await mockConsoleApis(page);
    const user = resolveE2eAdminUser(roleCase.roleId);

    await page.goto('/?e2eAuthBypass=true');

    await page.getByTestId('login-username').fill(user.username);
    await page.getByTestId('login-password').fill(user.password);
    await page.getByLabel('Role').click();
    await page.getByRole('option', { name: user.label }).click();
    await page.getByTestId('login-submit').click();

    await expandAllMenuGroups(page);

    for (const menuId of roleCase.expected) {
      await expect(page.getByTestId(menuId)).toBeVisible();
    }

    for (const menuId of roleCase.expectedDisabled) {
      await expect(page.getByTestId(menuId)).toBeVisible();
      await expect(page.getByTestId(menuId)).toBeDisabled();
      await expect(page.getByTestId(menuId)).toHaveAttribute('data-implemented', 'false');
    }

    for (const menuId of roleCase.notExpected) {
      await expect(page.getByTestId(menuId)).toHaveCount(0);
    }
  });
}

test('Fleet Administrator unlocks venue hours after choosing a venue', async ({ page }) => {
  await mockConsoleApis(page);
  const user = resolveE2eAdminUser('fleetAdmin');
  await page.goto('/?e2eAuthBypass=true');
  await page.getByTestId('login-username').fill(user.username);
  await page.getByTestId('login-password').fill(user.password);
  await page.getByLabel('Role').click();
  await page.getByRole('option', { name: user.label }).click();
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('menu-venue-hours')).toHaveCount(0);
  await page.getByTestId('header-venue').click();
  await page.getByTestId('header-venue-venue-demo-001').click();
  await expandAllMenuGroups(page);
  await expect(page.getByTestId('menu-group-venue')).toBeVisible();
  await expect(page.getByTestId('menu-venue-hours')).toBeVisible();
});