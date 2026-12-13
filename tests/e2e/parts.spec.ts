import { expect, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
} from './helpers';

function sidebar(page: Page) {
  return page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });
}

async function partAction(page: Page, part: string, action: string) {
  await sidebar(page)
    .getByRole('button', { name: `${part} actions`, exact: true })
    .click();
  await page.getByRole('menuitem', { name: action, exact: true }).click();
}

test('a project gains, renames, archives and restores parts, and the header follows the open app', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const name = `Parts ${suffix}`;
  await createAccount(page, `parts-${suffix}@example.test`, 'Parts owner');
  const workspace = await createWorkspace(page, `Parts ${suffix}`);
  const projectPath = await createApplication(page, workspace, name, 'website');
  const projectId = projectPath.split('/')[2]!;
  const header = page.locator('main [data-slot=page-header]');

  // A single-part project looks as it always has: pages, no parts.
  await showProjectTools(page);
  await expect(
    sidebar(page).getByRole('navigation', { name: 'Pages' }),
  ).toBeVisible();
  await expect(
    sidebar(page).getByRole('navigation', { name: 'Parts' }),
  ).toHaveCount(0);
  await expect(header.getByRole('link', { name: 'Publish' })).toBeVisible();

  await sidebar(page).getByRole('link', { name: 'Add to project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add to project' });
  await dialog.getByRole('radio', { name: 'Mobile app', exact: true }).click();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();

  // The new app opens at its Home page, and Publish leaves the header.
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(
    new RegExp(`/projects/${projectId}/apps/(?!${projectId})[^/]+/pages/`),
  );
  await expect(
    page.getByRole('form', { name: 'Page editor', exact: true }),
  ).toBeVisible();
  await expect(header.getByRole('link', { name: 'Publish' })).toHaveCount(0);
  const parts = sidebar(page).getByRole('navigation', { name: 'Parts' });
  await expect(
    parts.getByRole('link', { name: 'Web app', exact: true }),
  ).toBeVisible();
  await expect(parts.getByRole('link', { name: 'Mobile app' })).toHaveAttribute(
    'aria-current',
    'page',
  );

  await partAction(page, 'Mobile app', 'Rename');
  const rename = page.getByRole('dialog', { name: 'Rename Mobile app' });
  // The open dialog is URL state, so it survives a reload.
  await expect(page).toHaveURL(/panel=rename-part/);
  await page.reload();
  await expect(rename).toBeVisible();
  await rename.getByLabel('Name').fill('iPhone app');
  await rename.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(parts.getByRole('link', { name: 'iPhone app' })).toBeVisible();

  // Opening the Web app brings Publish back.
  await parts.getByRole('link', { name: 'Web app' }).click();
  await expect(page).toHaveURL(
    new RegExp(`/projects/${projectId}/apps/${projectId}/pages/`),
  );
  await expect(header.getByRole('link', { name: 'Publish' })).toBeVisible();

  await parts.getByRole('link', { name: 'iPhone app' }).click();
  await partAction(page, 'iPhone app', 'Archive');
  const archive = page.getByRole('alertdialog', {
    name: 'Archive iPhone app?',
  });
  await archive.getByRole('button', { name: 'Archive', exact: true }).click();

  // Archiving the open app returns to the project's remaining app.
  await expect(page).toHaveURL(
    new RegExp(`/projects/${projectId}/apps/${projectId}/pages/`),
  );
  await expect(
    sidebar(page).getByRole('navigation', { name: 'Parts' }),
  ).toHaveCount(0);

  // The command menu opens Add to project, where archived parts come back.
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', { name: 'Search Studio' });
  await search
    .getByRole('combobox', { name: 'Search Studio' })
    .fill(`Add to ${name}`);
  await search
    .getByRole('option', { name: `Add to ${name}`, exact: true })
    .click();
  await dialog
    .getByRole('button', { name: 'Restore iPhone app', exact: true })
    .click();
  await expect(
    dialog.getByRole('button', { name: 'Restore iPhone app' }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(
    parts.getByRole('link', { name: 'iPhone app', exact: true }),
  ).toBeVisible();
});
