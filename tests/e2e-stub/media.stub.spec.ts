import { expect, test } from '@playwright/test';
import { signInAsCloudAdmin, signInAsVenueAdmin } from '../helpers/auth';
import { openMenuItem } from '../helpers/menuNav';
import { DATA, forwardCloud, playerCall, resetData, staffCall } from './support';

/**
 * Media on real cloud data (SW-175). What staff change here decides what a Player can pick, so
 * each change is checked from the Player's side too.
 */
test.beforeEach(async () => { await resetData(); });

async function openMedia(page) {
  await forwardCloud(page);
  await signInAsVenueAdmin(page);
  await openMenuItem(page, 'venue', 'menu-media');
  await expect(page.getByRole('heading', { name: 'Experience Library', exact: true })).toBeVisible();
}

async function openCatalog(page) {
  await forwardCloud(page);
  await signInAsCloudAdmin(page);
  await openMenuItem(page, 'organization', 'menu-media-catalog');
  await expect(page.getByRole('heading', { name: 'Media Catalog', exact: true })).toBeVisible();
}

const card = (page, mediaId: string) => page.getByTestId(`experience-card-${mediaId}`);

/** A title this customer owns, offered at the venue. */
async function ownTitle(name: string) {
  const made = await staffCall('/media', { name, visibility: 'private', ageRating: 8, intensity: 2, capabilities: ['full_body'] }, 'POST');
  expect(made.status, JSON.stringify(made.body)).toBeLessThan(300);
  const { mediaId } = made.body.media;
  const placed = await staffCall(`/venues/${DATA.chicago}/media-library/${mediaId}`, { enabled: true, enabledDeviceIds: [DATA.full], sessionLengths: [30] }, 'PUT');
  expect(placed.status, JSON.stringify(placed.body)).toBeLessThan(300);
  return mediaId as string;
}

/** What the Player is offered for the full treadmill, by title id. */
async function offered() {
  const query = `userId=${DATA.adultUser}&at=2099-09-03T16:00:00.000Z`;
  const res = await playerCall(DATA.adultPlayer, `/venues/${DATA.chicago}/devices/${DATA.full}/selectable-media?${query}`);
  expect(res.status).toBe(200);
  return Object.fromEntries(res.body.titles.map((t) => [t.mediaId, t]));
}

test('the venue library lists this tenant\'s titles and no other tenant\'s', async ({ page }) => {
  await openMedia(page);
  await expect(card(page, DATA.trail)).toContainText('Trail');
  await expect(page.getByTestId('experience-library-filters')).toContainText('All Titles');
  await expect(page.getByText('Tenant B Only')).toHaveCount(0);
});

test('hiding a title takes it away from Players, and showing it gives it back', async ({ page }) => {
  expect((await offered())[DATA.trail]?.selectable).toBe(true);
  await openMedia(page);
  await page.getByTestId(`menu-enabled-${DATA.trail}`).click();
  await expect(card(page, DATA.trail)).toContainText('Hidden');
  await expect.poll(async () => (await offered())[DATA.trail]?.selectable ?? false).toBe(false);
  await page.getByTestId(`menu-enabled-${DATA.trail}`).click();
  await expect.poll(async () => (await offered())[DATA.trail]?.selectable ?? false).toBe(true);
});

test('a title created in the console is stored and appears in the catalog', async ({ page }) => {
  await openCatalog(page);
  await page.getByTestId('create-media').click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Desert Dash');
  await page.getByRole('textbox', { name: 'Description' }).fill('A trail through the dunes');
  await page.getByTestId('media-editor-save').click();
  await expect(page.getByText('Created Desert Dash')).toBeVisible();

  const listed = await staffCall('/media');
  const created = listed.body.media.find((m) => m.name === 'Desert Dash');
  expect(created, 'the cloud stored the title').toBeTruthy();
  await page.getByTestId('media-tab-licenses').click();
  await expect(page.getByText('Desert Dash', { exact: true })).toBeVisible();
});

test('editing a title saves the new name', async ({ page }) => {
  await openCatalog(page);
  await page.getByTestId('media-tab-licenses').click();
  await page.getByTestId(`edit-media-${DATA.trail}`).click();
  await page.getByRole('textbox', { name: 'Name' }).fill('Trail Reborn');
  await page.getByTestId('media-editor-save').click();
  await expect(page.getByText('Updated Trail Reborn')).toBeVisible();
  const listed = await staffCall('/media');
  expect(listed.body.media.find((m) => m.mediaId === DATA.trail)?.name).toBe('Trail Reborn');
});

test('a venue\'s own title is unpublished, published again, and deleted', async ({ page }) => {
  const mediaId = await ownTitle('House Run');
  await forwardCloud(page);
  await signInAsCloudAdmin(page);
  await openMenuItem(page, 'venue', 'menu-media');
  await page.getByTestId(`unpublish-media-${mediaId}`).click();
  await expect(page.getByText('Unpublished House Run')).toBeVisible();
  expect((await offered())[mediaId]?.selectable ?? false).toBe(false);

  await page.getByTestId(`publish-media-${mediaId}`).click();
  await expect(page.getByText('Published House Run')).toBeVisible();
  expect((await staffCall('/media')).body.media.find((m) => m.mediaId === mediaId)?.published).toBe(true);

  await page.getByTestId(`unpublish-media-${mediaId}`).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByTestId(`delete-media-${mediaId}`).click();
  await expect(page.getByText('Deleted House Run')).toBeVisible();
  expect((await staffCall('/media')).body.media.some((m) => m.mediaId === mediaId)).toBe(false);
});

test('the royalties tab opens on this tenant\'s data without an error', async ({ page }) => {
  await forwardCloud(page);
  await signInAsCloudAdmin(page);
  await openMenuItem(page, 'organization', 'menu-billing');
  await expect(page.getByRole('heading', { name: /Payments & Billing|Commerce/ })).toBeVisible();
  await page.getByTestId('commerce-tab-royalties').click();
  await expect(page.getByTestId('media-royalties-table')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
