import { expect, test } from '@playwright/test';
import {
  createApplication,
  createWorkspace,
  signUp,
  waitForHydration,
} from './helpers';

test('discovers built-ins, reviews permissions, installs, verifies and uses Notes', async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await signUp(
    page,
    `plugins-${crypto.randomUUID()}@example.test`,
    'Plugin owner',
  );
  const workspace = await createWorkspace(page, 'Plugin workspace');
  const application = await createApplication(
    page,
    workspace,
    'Plugin application',
  );
  await page.getByRole('link', { name: 'Plugins', exact: true }).click();
  await expect(page).toHaveURL(`${application}/plugins`);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByText('No plugins installed in this application.'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Built-in plugins' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Review Notes' }).click();
  await expect(
    page.getByRole('heading', { name: 'Requested permissions' }),
  ).toBeVisible();
  await expect(page.getByText('Create and update notes')).toBeVisible();
  await page.reload();
  await waitForHydration(page);
  await page
    .getByRole('button', { name: 'Install Notes', exact: true })
    .click();
  await expect(page).toHaveURL(`${application}/plugins`);
  await expect(page.getByText('Installed · Ready')).toBeVisible();
  await page.reload();
  await waitForHydration(page);
  await page.getByRole('link', { name: 'Open Notes' }).click();
  const installationUrl = page.url();
  await expect(
    page.getByRole('heading', { name: 'Notes', exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const create = page.getByRole('form', { name: 'New note' });
  await create
    .getByLabel('Title', { exact: true })
    .fill('First persisted note');
  await create
    .getByLabel('Body', { exact: true })
    .fill('Created through the installed plugin.');
  await create.getByRole('button', { name: 'Create note' }).click();
  const edit = page.getByRole('form', { name: 'Edit First persisted note' });
  await expect(edit).toBeVisible();
  await edit
    .getByLabel('Body', { exact: true })
    .fill('Updated through the same capability.');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Revision 2')).toBeVisible();
  await page.reload();
  await waitForHydration(page);
  await expect(
    page
      .getByRole('form', { name: 'Edit First persisted note' })
      .getByLabel('Body', { exact: true }),
  ).toHaveValue('Updated through the same capability.');
  const second = await context.newPage();
  await second.goto(installationUrl);
  await waitForHydration(second);
  const stale = second.getByRole('form', { name: 'Edit First persisted note' });
  await stale.getByLabel('Body', { exact: true }).fill('Stale draft');
  const current = page.getByRole('form', { name: 'Edit First persisted note' });
  await current
    .getByLabel('Body', { exact: true })
    .fill('Current saved version');
  await current.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Revision 3')).toBeVisible();
  await stale.getByRole('button', { name: 'Save changes' }).click();
  await expect(stale.getByRole('alert')).toContainText('Your draft is kept');
  await expect(stale.getByLabel('Body', { exact: true })).toHaveValue(
    'Stale draft',
  );
  await second.close();
  await page.reload();
  await waitForHydration(page);
  await expect(
    page
      .getByRole('form', { name: 'Edit First persisted note' })
      .getByLabel('Body', { exact: true }),
  ).toHaveValue('Current saved version');
  await page.getByRole('link', { name: 'Back to plugins' }).click();
  await page.goBack();
  await expect(page).toHaveURL(installationUrl);
  await expect(
    page.getByRole('heading', { name: 'Notes', exact: true }),
  ).toBeVisible();
  const sibling = await createApplication(
    page,
    workspace,
    'Sibling application',
  );
  const installationId = new URL(installationUrl).pathname.split('/').at(-1);
  await page.goto(`${sibling}/plugins/${installationId}`);
  await expect(
    page.getByRole('heading', { name: 'Plugin unavailable' }),
  ).toBeVisible();
  await expect(
    page.getByRole('form', { name: 'Edit First persisted note' }),
  ).toHaveCount(0);
});
