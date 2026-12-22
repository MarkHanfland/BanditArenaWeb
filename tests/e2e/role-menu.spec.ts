import { expect, test } from '@playwright/test';
import { resolveE2eAdminUser } from '../helpers/auth';
import { expandAllMenuGroups } from '../helpers/menuNav';
import { mockConsoleApis } from '../helpers/mockApis';

type RoleCase = {
  roleId: 'operator' | 'technician' | 'venueAdmin' | 'fleetAdmin' | 'cloudAdmin' | 'accountOwner' | 'billingAdmin' | 'frontDesk' | 'orgAdmin' | 'instructor' | 'support';
  expected: string[];
  /** Roadmap pages. They stay out of the menu until they are built. */
  notBuilt: string[];
  notExpected: string[];
};

// Cloud menus follow FR-SW-AUTH-010 and the venue / fleet / organization console levels.
const roleCases: RoleCase[] = [
  {
    roleId: 'operator',
    expected: ['menu-venue', 'menu-media', 'menu-group-venue'],
    notBuilt: [],
    notExpected: [
      'menu-dashboard',
      'menu-treadmill',
      'menu-users',
      'menu-fleet',
      'menu-billing',
      'menu-media-catalog',
      'menu-staff',
      'menu-sessions',
      'menu-group-fleet',
      'menu-group-organization',
    ],
  },
  {
    roleId: 'technician',
    expected: ['menu-group-fleet', 'menu-support'],
    notBuilt: ['menu-diagnostics'],
    notExpected: [
      'menu-media',
      'menu-group-venue',
      'menu-dashboard',
      'menu-fleet',
      'menu-media-catalog',
      'menu-usage',
      'menu-billing',
      'menu-users',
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
      'menu-group-organization',
    ],
    notBuilt: ['menu-notifications', 'menu-media-uploads', 'menu-session-recordings'],
    notExpected: [
      'menu-fleet',
      'menu-usage',
      'menu-billing',
      'menu-accounts',
      'menu-service-logs',
      'menu-onboarding',
      'menu-dashboard',
      'menu-group-fleet',
      'menu-live-queue',
      'menu-cohorts',
      'menu-media-catalog',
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
    notBuilt: ['menu-firmware', 'menu-diagnostics'],
    notExpected: [
      'menu-users',
      'menu-sessions',
      'menu-media',
      'menu-media-catalog',
      'menu-staff',
      'menu-accounts',
      'menu-reservations',
      'menu-audit',
      'menu-onboarding',
      'menu-venue',
      'menu-venue-configuration',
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
      'menu-media-catalog',
      'menu-billing',
      'menu-accounts',
      'menu-usage',
      'menu-service-logs',
      'menu-audit',
      'menu-group-venue',
      'menu-group-organization',
      'menu-staff',
    ],
    notBuilt: ['menu-subscriptions', 'menu-roles'],
    notExpected: ['menu-fleet', 'menu-group-fleet', 'menu-onboarding'],
  },
  {
    roleId: 'accountOwner',
    expected: [
      'menu-venue', 'menu-onboarding', 'menu-users', 'menu-reservations', 'menu-staff', 'menu-sessions', 'menu-incidents', 'menu-media', 'menu-media-catalog',
      'menu-billing', 'menu-usage', 'menu-audit', 'menu-group-venue', 'menu-group-organization',
    ],
    notBuilt: ['menu-notifications'],
    notExpected: ['menu-dashboard', 'menu-fleet', 'menu-accounts', 'menu-service-logs', 'menu-group-fleet', 'menu-live-queue', 'menu-cohorts'],
  },
  {
    roleId: 'billingAdmin',
    expected: ['menu-billing', 'menu-media-catalog', 'menu-group-organization'],
    notBuilt: [],
    notExpected: ['menu-dashboard', 'menu-users', 'menu-reservations', 'menu-staff', 'menu-fleet', 'menu-accounts', 'menu-media', 'menu-group-venue'],
  },
  {
    roleId: 'frontDesk',
    expected: ['menu-venue', 'menu-reservations', 'menu-users', 'menu-incidents', 'menu-group-venue'],
    notBuilt: [],
    notExpected: ['menu-dashboard', 'menu-staff', 'menu-sessions', 'menu-billing', 'menu-media', 'menu-fleet', 'menu-onboarding', 'menu-group-organization', 'menu-group-fleet'],
  },
  {
    roleId: 'orgAdmin',
    expected: ['menu-organizations', 'menu-group-organization'],
    notBuilt: [],
    notExpected: ['menu-dashboard', 'menu-users', 'menu-reservations', 'menu-billing', 'menu-fleet', 'menu-group-venue', 'menu-accounts', 'page-coming-soon'],
  },
  {
    roleId: 'instructor',
    expected: ['menu-cohorts', 'menu-venue', 'menu-sessions', 'menu-group-venue'],
    notBuilt: [],
    notExpected: ['menu-dashboard', 'menu-users', 'menu-reservations', 'menu-staff', 'menu-billing', 'menu-fleet', 'menu-live-queue'],
  },
  {
    roleId: 'support',
    expected: [],
    notBuilt: [],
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

    for (const menuId of [...roleCase.notBuilt, ...roleCase.notExpected]) {
      await expect(page.getByTestId(menuId)).toHaveCount(0);
    }
  });
}

test('Fleet Administrator reads venue settings after choosing a venue', async ({ page }) => {
  await mockConsoleApis(page);
  const user = resolveE2eAdminUser('fleetAdmin');
  await page.goto('/?e2eAuthBypass=true');
  await page.getByTestId('login-username').fill(user.username);
  await page.getByTestId('login-password').fill(user.password);
  await page.getByLabel('Role').click();
  await page.getByRole('option', { name: user.label }).click();
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('menu-venue-configuration')).toHaveCount(0);
  await page.getByTestId('header-venue').click();
  await page.getByTestId('header-venue-venue-demo-001').click();
  await expandAllMenuGroups(page);
  await expect(page.getByTestId('menu-group-venue')).toBeVisible();
  await page.getByTestId('menu-venue-configuration').click();
  // The cloud lets them read the venue, not change it.
  await expect(page.getByTestId('venue-configuration-read-only')).toContainText('A Venue Administrator or Account Owner changes them');
  await expect(page.getByTestId('venue-type-change')).toHaveCount(0);
  await page.getByTestId('settings-tab-hours').click();
  await expect(page.getByTestId('venue-hours')).toBeVisible();
  await expect(page.getByTestId('venue-configuration-save')).toHaveCount(0);
  await expect(page.getByTestId('hours-closed-monday')).toBeDisabled();
});