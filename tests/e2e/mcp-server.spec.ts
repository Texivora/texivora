import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dropFiles,
  projectResource,
} from './helpers';

test('an owner makes a tool for agents, changes it and turns it off', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `mcp-${crypto.randomUUID()}@example.test`,
    'Tools owner',
  );
  const workspace = await createWorkspace(page, 'Tools workspace');
  await createApplication(page, workspace, 'Tools app', 'website');
  await (await projectResource(page, 'Files')).click();
  await dropFiles(page.getByText('No files yet', { exact: true }), [
    { name: 'menu.txt', mimeType: 'text/plain', buffer: Buffer.from('Soup') },
  ]);
  await expect(page.getByRole('link', { name: 'menu.txt' })).toBeVisible();

  await (await projectResource(page, 'MCP server')).click();
  await expect(page.getByText(/\/tools\/[\da-f-]{36}$/)).toBeVisible();
  await page.getByRole('link', { name: 'New tool' }).click();
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await page.getByLabel('Name', { exact: true }).fill('Update the menu');
  await page
    .getByLabel('What it does', { exact: true })
    .fill('Replaces the menu.');
  await page.getByRole('combobox', { name: 'Add a step' }).click();
  await page.getByRole('option', { name: 'Replace files' }).click();
  const step = page.getByRole('listitem', { name: 'Step 1' });
  await step.getByRole('combobox', { name: 'Where File comes from' }).click();
  await page.getByRole('option', { name: 'Always the same' }).click();
  await save.click();
  await expect(page.getByText('Fill in every value.')).toBeVisible();
  await step.getByRole('combobox', { name: 'File', exact: true }).click();
  await page.getByRole('option', { name: 'menu.txt' }).click();
  await save.click();

  const tool = page.getByRole('link', { name: 'Update the menu' });
  await tool.click();
  await expect(
    step.getByRole('combobox', { name: 'File', exact: true }),
  ).toHaveText('menu.txt');
  await page.getByLabel('Name', { exact: true }).fill('Replace the menu');
  await save.click();
  const isOn = page.getByRole('switch', {
    name: 'Agents can use Replace the menu',
  });
  await isOn.click();
  await expect(isOn).not.toBeChecked();
  await page.reload();
  await expect(isOn).not.toBeChecked();
});
