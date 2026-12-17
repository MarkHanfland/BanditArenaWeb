import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { signInAs } from '../helpers/auth';
import { openMenuItem } from '../helpers/menuNav';
import { createCloudFixture, mockConsoleApis } from '../helpers/mockApis';

/** FR-SW-SVC-015, FR-SW-AUTH-017: the audit log, support access, retention, privacy requests, and features. */
function auditFixture() {
  const fixture = createCloudFixture();
  fixture.auditLogs = [{
    auditId: 'aud-1', at: '2026-12-16T15:00:00.000Z', action: 'venue.patch', resourceType: 'venue', resourceId: 'venue-demo-001',
    actor: { type: 'staff', sub: 'sub-1', username: 'owner@example.com' }, details: { field: 'holidays' },
  }];
  fixture.retentionPolicies = [{ dataClass: 'telemetry_detail', retentionDays: 396, description: 'Session telemetry detail (13 months)' }];
  fixture.supportGrants = [{
    grantId: 'sag-1', ticketId: 'T-9', agentName: 'support@bandit.example', reason: 'Machine will not pair', status: 'active',
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600_000).toISOString(),
  }];
  fixture.featureFlags = [{ flagId: 'computer_players', enabled: false, description: 'Mixed-presence computer players', override: false }];
  return fixture;
}

async function open(page, role: 'accountOwner' | 'cloudAdmin', fixture = auditFixture()) {
  await mockConsoleApis(page, fixture);
  await signInAs(page, role);
  await openMenuItem(page, 'organization', 'menu-audit');
  await expect(page.getByTestId('audit-page')).toBeVisible();
  return fixture;
}

test('an Account Owner reads who did what and ends support access', async ({ page }) => {
  await open(page, 'accountOwner');
  await expect(page.getByTestId('audit-row')).toContainText('Changed venue settings');
  await expect(page.getByTestId('audit-row')).toContainText('owner@example.com');
  // Erasure and features belong to the Cloud Administrator.
  await expect(page.getByTestId('audit-tab-privacy')).toHaveCount(0);
  await expect(page.getByTestId('audit-tab-features')).toHaveCount(0);

  await page.getByTestId('audit-tab-support').click();
  await expect(page.getByTestId('support-grant-sag-1')).toContainText('Ticket T-9');
  await page.getByTestId('support-grant-end-sag-1').click();
  await expect(page.getByTestId('support-grant-sag-1')).toContainText('Ended');

  await page.getByTestId('audit-tab-retention').click();
  await expect(page.getByTestId('retention-telemetry_detail')).toContainText('396 days');
  await expect(page.getByTestId('retention-edit-telemetry_detail')).toHaveCount(0);
});

test('the log filters ask the cloud for that area and those days', async ({ page }) => {
  await open(page, 'accountOwner');
  const asked = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname.endsWith('/audit/logs') && url.searchParams.get('resourceType') === 'venue';
  });
  await page.getByTestId('audit-area').click();
  await page.getByRole('option', { name: 'Venues' }).click();
  await asked;
  const day = page.waitForRequest((request) => new URL(request.url()).searchParams.has('from'));
  await page.getByTestId('audit-from').fill('2026-12-01');
  await day;
});

test('a Cloud Administrator answers privacy requests, and erasing has to be typed', async ({ page }) => {
  await open(page, 'cloudAdmin');
  await page.getByTestId('audit-tab-privacy').click();
  await page.getByTestId('privacy-player').fill('Alex');
  await page.getByRole('option', { name: /Alex Runner/ }).click();
  const download = page.waitForEvent('download');
  await page.getByTestId('privacy-export').click();
  const file = await (await download).path();
  expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toHaveProperty('sessions');

  await page.getByTestId('privacy-erase').click();
  await expect(page.getByTestId('privacy-erase-confirm')).toBeDisabled();
  await page.getByTestId('privacy-erase-typed').fill('erase');
  await page.getByTestId('privacy-erase-confirm').click();
  await expect(page.getByTestId('privacy-message')).toContainText('were erased');
});

test('a Cloud Administrator changes a retention period and a feature', async ({ page }) => {
  const fixture = await open(page, 'cloudAdmin');
  await page.getByTestId('audit-tab-retention').click();
  await page.getByTestId('retention-edit-telemetry_detail').click();
  await page.getByTestId('retention-days').fill('0');
  await expect(page.getByTestId('retention-save')).toBeDisabled();
  await page.getByTestId('retention-days').fill('90');
  const saved = page.waitForRequest((request) => request.method() === 'PUT' && request.url().includes('/audit/retention-policies/telemetry_detail'));
  await page.getByTestId('retention-save').click();
  expect((await saved).postDataJSON()).toMatchObject({ retentionDays: 90 });

  await page.getByTestId('audit-tab-features').click();
  await page.getByTestId('feature-computer_players').click();
  await expect(page.getByTestId('feature-computer_players')).toBeChecked();
  expect(fixture.featureFlags[0]).toMatchObject({ enabled: true, override: true });
});
