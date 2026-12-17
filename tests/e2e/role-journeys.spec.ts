import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { mockConsoleApis, createCloudFixture } from '../helpers/mockApis';
import { expandAllMenuGroups, expandMenuGroup } from '../helpers/menuNav';

// Role-journey acceptance (PM review, FR-SW-UI-014 / FR-SW-UI-017 / FR-SW-UI-018).
// Each role lands on the screen its job needs, and sees only the chrome it can use.

test.describe('the console is cloud-only, so no role sees the local device chrome', () => {
  for (const roleId of ['frontDesk', 'accountOwner', 'billingAdmin', 'operator', 'venueAdmin'] as const) {
    test(`${roleId} sees no device status band and no Safety Stop`, async ({ page }) => {
      await mockConsoleApis(page);
      await signInAs(page, roleId);
      await expect(page.getByTestId('sign-out')).toBeVisible();
      await expect(page.getByTestId('device-status-band')).toHaveCount(0);
      await expect(page.getByTestId('header-player-select')).toHaveCount(0);
      await expect(page.getByTestId('header-session-start')).toHaveCount(0);
      await expect(page.getByTestId('safety-control')).toHaveCount(0);
    });
  }
});

test.describe('remote safety stop lives on the venue dashboard', () => {
  test('the local safety banner is not the venue control', async ({ page }) => {
    await mockConsoleApis(page);
    await signInAs(page, 'venueAdmin');
    await expect(page.getByRole('heading', { name: 'Venue Dashboard' })).toBeVisible();
    await expect(page.getByTestId('safety-stop-banner')).toHaveCount(0);
    await expect(page.getByTestId('safety-control')).toHaveCount(0);
  });
});

test.describe('customer billing roles land on their own invoices', () => {
  for (const roleId of ['accountOwner', 'billingAdmin'] as const) {
    test(`${roleId} opens Payments & Billing on Invoices, not Bandit's price list`, async ({ page }) => {
      await mockConsoleApis(page);
      await page.route('**/billing/invoices', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          invoices: [{
            invoiceId: 'inv-e2e-001',
            createdAt: new Date().toISOString(),
            totalUsd: 1250,
            status: 'issued',
            downloadUrl: 'https://billing.local/invoices/inv-e2e-001.pdf',
          }],
        }),
      }));
      await signInAs(page, roleId);
      await expandMenuGroup(page, 'organization');
      await page.getByTestId('menu-billing').click();
      await expect(page.getByRole('heading', { name: 'Payments & Billing' })).toBeVisible();
      await expect(page.getByTestId('commerce-tab-invoices')).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByTestId('billing-invoices-table')).toContainText('inv-e2e-001');
      await expect(page.getByTestId('commerce-tab-models')).toHaveCount(0);
    });
  }

  test('cloud admin still sees the internal Commerce page', async ({ page }) => {
    await mockConsoleApis(page);
    await signInAs(page, 'cloudAdmin');
    await expandMenuGroup(page, 'organization');
    await page.getByTestId('menu-billing').click();
    await expect(page.getByRole('heading', { name: 'Commerce' })).toBeVisible();
    await expect(page.getByTestId('commerce-tab-invoices')).toHaveCount(0);
  });
});

// FR-SW-UI-018 role journeys: given this role, when it signs in, it lands on this page, sees these
// controls, and does not see those.
const JOURNEYS = [
  { role: 'frontDesk', lands: 'menu-venue', heading: 'Venue Dashboard', sees: ['menu-venue', 'menu-reservations', 'menu-users', 'menu-incidents'], hidden: ['menu-venue-configuration', 'menu-staff', 'menu-billing', 'menu-fleet', 'menu-dashboard'] },
  { role: 'accountOwner', lands: 'menu-onboarding', heading: 'Onboarding', sees: ['menu-onboarding', 'menu-reservations', 'menu-venue-configuration', 'menu-staff', 'menu-billing'], hidden: ['menu-fleet', 'menu-dashboard', 'menu-treadmill'] },
  { role: 'billingAdmin', lands: 'menu-billing', heading: 'Payments & Billing', sees: ['menu-billing'], hidden: ['menu-reservations', 'menu-fleet', 'menu-dashboard', 'menu-staff'] },
  { role: 'fleetAdmin', lands: 'menu-fleet', heading: 'Fleet', sees: ['menu-fleet'], hidden: ['menu-reservations', 'menu-staff', 'menu-dashboard', 'menu-venue-configuration'] },
  { role: 'cloudAdmin', lands: 'menu-venue', heading: 'Venue Dashboard', sees: ['menu-accounts', 'menu-venue', 'menu-billing'], hidden: ['menu-fleet', 'menu-dashboard'] },
  { role: 'venueAdmin', lands: 'menu-venue', heading: 'Venue Dashboard', sees: ['menu-venue', 'menu-reservations', 'menu-venue-configuration'], hidden: ['menu-billing', 'menu-fleet', 'menu-dashboard'] },
  { role: 'operator', lands: 'menu-venue', heading: 'Venue Dashboard', sees: ['menu-venue'], hidden: ['menu-reservations', 'menu-billing', 'menu-fleet', 'menu-dashboard'] },
  { role: 'technician', lands: 'menu-support', heading: 'Support', sees: ['menu-support'], hidden: ['menu-reservations', 'menu-billing', 'menu-fleet', 'menu-dashboard'] },
] as const;

test.describe('FR-SW-UI-015 Front Desk camera scan and Operator bind code', () => {
  test('Front Desk can open the camera scan for a Player pass', async ({ page }) => {
    await mockConsoleApis(page);
    await signInAs(page, 'frontDesk');
    await page.getByTestId('menu-reservations').click();
    await expect(page.getByTestId('check-in-scan')).toBeVisible();
    await page.getByTestId('check-in-scan').click();
    await expect(page.getByTestId('pass-scan-dialog')).toBeVisible();
    await expect(page.getByTestId('pass-scan-photo')).toBeVisible();
    await page.getByTestId('pass-scan-cancel').click();
    await expect(page.getByTestId('pass-scan-dialog')).toHaveCount(0);
  });

  test('Operator lands on the venue dashboard with a minimal venue menu', async ({ page }) => {
    await mockConsoleApis(page);
    await signInAs(page, 'operator');
    await expect(page.getByRole('heading', { name: 'Venue Dashboard' })).toBeVisible();
    await expect(page.getByTestId('menu-venue')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('menu-reservations')).toHaveCount(0);
  });
});

test.describe('FR-SW-UI-018 Field Service Technician Support tickets', () => {
  test('a Technician can open a ticket on Support', async ({ page }) => {
    await mockConsoleApis(page);
    await signInAs(page, 'technician');
    await expect(page.getByRole('heading', { name: 'Support', exact: true })).toBeVisible();
    await expect(page.getByTestId('support-table')).toContainText('Belt drift on Bay 1');
    await page.getByTestId('support-subject').fill('Encoder noise');
    await page.getByTestId('support-device').fill('i1');
    await page.getByTestId('support-description').fill('Clicking from the left encoder.');
    await page.getByTestId('support-create').click();
    await expect(page.getByTestId('support-action')).toContainText('opened');
    await expect(page.getByTestId('support-table')).toContainText('Encoder noise');
  });
});

test('FR-SW-UI-018: the venue dashboard names every machine and who is playing', async ({ page }) => {
  await mockConsoleApis(page);
  await signInAs(page, 'venueAdmin');
  await expect(page.getByRole('heading', { name: 'Venue Dashboard' })).toBeVisible();
  await expect(page.getByTestId('venue-machine-i1')).toContainText('Lab Bay 1');
  await expect(page.getByTestId('venue-machine-i1')).toContainText('Alex Runner');
  await expect(page.getByTestId('venue-machine-i-provisioned')).toContainText('Staging Bay');
  await expect(page.getByTestId('venue-stat-sessions')).toContainText('1');
  await page.getByTestId('menu-venue-machines').click();
  await expect(page.getByRole('heading', { name: 'Machines' })).toBeVisible();
});

test.describe('FR-SW-UI-018 each role lands on its own page', () => {
  for (const journey of JOURNEYS) {
    test(`FR-SW-UI-018: ${journey.role} lands on ${journey.lands}`, async ({ page }) => {
      await mockConsoleApis(page);
      await signInAs(page, journey.role);
      await expect(page.getByTestId('sign-out')).toBeVisible();
      await expandAllMenuGroups(page);
      await expect(page.getByTestId(journey.lands)).toHaveAttribute('aria-current', 'page');
      if (journey.heading) await expect(page.getByRole('heading', { name: journey.heading, exact: true })).toBeVisible();
      for (const id of journey.sees) await expect(page.getByTestId(id)).toBeVisible();
      for (const id of journey.hidden) await expect(page.getByTestId(id)).toHaveCount(0);
    });
  }
});

test.describe('FR-SW-UI-016 Account Owner onboarding checklist', () => {
  test('an unfinished checklist shows waiting steps and does not offer Reservations yet', async ({ page }) => {
    await mockConsoleApis(page);
    await signInAs(page, 'accountOwner');
    await expect(page.getByTestId('onboarding-page')).toBeVisible();
    await expect(page.getByTestId('onboarding-waiting')).toBeVisible();
    await expect(page.getByTestId('onboarding-step-agreement_signed')).toContainText('Waiting');
    await expect(page.getByTestId('onboarding-continue')).toHaveCount(0);
  });

  test('a finished checklist lands the Account Owner on the Venue Dashboard', async ({ page }) => {
    const fixture = createCloudFixture();
    fixture.onboardingComplete = true;
    await mockConsoleApis(page, fixture);
    await signInAs(page, 'accountOwner');
    await expect(page.getByTestId('menu-venue')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Venue Dashboard', exact: true })).toBeVisible();
    await expandAllMenuGroups(page);
    await page.getByTestId('menu-onboarding').click();
    await expect(page.getByTestId('onboarding-complete')).toBeVisible();
    await page.getByTestId('onboarding-continue').click();
    await expect(page.getByTestId('menu-reservations')).toHaveAttribute('aria-current', 'page');
  });
});
