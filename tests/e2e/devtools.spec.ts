import { expect, test } from '@playwright/test';

test('development tools expose Router, Query, Form and live React Layout definitions', async ({
  page,
}) => {
  await page.goto('/login');
  await page
    .getByRole('button', { name: 'Open TanStack Devtools', exact: true })
    .click();
  await expect(
    page.getByText('TanStack Router', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText('TanStack Query', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText('TanStack Form', { exact: true }).first(),
  ).toBeVisible();
  await page.getByText('React Layout · Auth', { exact: true }).first().click();
  await expect(
    page.getByPlaceholder('Search resources, states…'),
  ).toBeVisible();
  await expect(page.getByText('login', { exact: true }).first()).toBeVisible();
  await page
    .getByText('React Layout · Studio', { exact: true })
    .first()
    .click();
  await expect(
    page.getByText('workspaces', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText('applications', { exact: true }).first(),
  ).toBeVisible();
});
