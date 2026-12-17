import { expect, test } from '@playwright/test';
import { signInAsCloudAdmin } from '../helpers/auth';
import { openMenuItem } from '../helpers/menuNav';
import { DATA, forwardCloud, resetData, staffCall } from './support';

/** FR-SW-SVC-015 on real cloud data: what the page changes is stored, and the log shows it. */
test.beforeEach(async () => { await resetData(); });

async function openAudit(page) {
  await forwardCloud(page);
  await signInAsCloudAdmin(page);
  await openMenuItem(page, 'organization', 'menu-audit');
  await expect(page.getByTestId('audit-page')).toBeVisible();
}

test('a retention change is stored, with its reason in the log', async ({ page }) => {
  await openAudit(page);
  await page.getByTestId('audit-tab-retention').click();
  await page.getByTestId('retention-edit-telemetry_detail').click();
  await page.getByTestId('retention-days').fill('500');
  await page.getByTestId('retention-save').click();
  // Longer than the standard schedule needs a reason.
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('reason');
  await page.getByTestId('retention-reason').fill('Insurer asked for a longer period');
  await page.getByTestId('retention-save').click();
  await expect(page.getByTestId('retention-telemetry_detail')).toContainText('500 days');

  await page.getByTestId('audit-tab-activity').click();
  await expect(page.getByTestId('audit-row').first()).toContainText('Insurer asked for a longer period');
});

test('erasing a Player removes their details and leaves the record', async ({ page }) => {
  await openAudit(page);
  await page.getByTestId('audit-tab-privacy').click();
  await page.getByTestId('privacy-player').fill('Adult Player');
  await page.getByRole('option', { name: /Adult Player/ }).click();
  await page.getByTestId('privacy-erase').click();
  await page.getByTestId('privacy-erase-typed').fill('ERASE');
  await page.getByTestId('privacy-erase-confirm').click();
  await expect(page.getByTestId('privacy-message')).toContainText('were erased');
  const { body } = await staffCall(`/users/${DATA.adultUser}`);
  expect(body.user).toMatchObject({ erased: true, name: 'ANONYMIZED', phone: null });
});
