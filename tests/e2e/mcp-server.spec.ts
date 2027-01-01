import { expect, test } from '@playwright/test';
import { connectAgent, projectTools, toolAnswer } from './agent';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dropFiles,
  projectResource,
  waitForHydration,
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
  await step.getByRole('button', { name: 'PDFs', exact: true }).click();
  await step.getByLabel('Allowed files').fill('application/pdf, .tex');
  await save.click();

  const tool = page.getByRole('link', { name: 'Update the menu' });
  await tool.click();
  await expect(
    step.getByRole('combobox', { name: 'File', exact: true }),
  ).toHaveText('menu.txt');
  await expect(step.getByLabel('Allowed files')).toHaveValue(
    'application/pdf, .tex',
  );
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

test('someone accepts what their agent wants to do with a tool', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `waits-${crypto.randomUUID()}@example.test`,
    'Tools owner',
  );
  const workspace = await createWorkspace(page, 'Waiting workspace');
  await createApplication(page, workspace, 'Waiting app', 'website');
  await (await projectResource(page, 'MCP server')).click();
  const { pathname: tools } = new URL(
    await page.getByText(/\/tools\/[\da-f-]{36}$/).innerText(),
  );
  await page.getByRole('link', { name: 'New tool' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Write the menu');
  await page
    .getByLabel('What it does', { exact: true })
    .fill('Writes the menu of this week.');
  await page.getByRole('combobox', { name: 'Add a step' }).click();
  await page.getByRole('option', { name: 'Write text files' }).click();
  await page.getByRole('switch', { name: 'Ask someone first' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Write the menu' }),
  ).toBeVisible();

  const token = await connectAgent(page, request, projectTools);
  const { waits } = await toolAnswer(
    request,
    token,
    'write_the_menu',
    { name: 'menu.md', text: 'Soup' },
    tools,
  );
  expect(waits).toContain('Nothing is changed yet');

  await page.goto('/');
  await waitForHydration(page);
  await page
    .getByRole('button', { name: 'Notifications, 1 to review' })
    .click();
  await page
    .getByRole('listitem', { name: 'Claude Code waits for you' })
    .getByRole('link', { name: 'Review' })
    .click();
  const call = page.getByRole('article', { name: 'Write the menu' });
  await expect(call.getByText('Soup')).toBeVisible();
  await call.getByRole('button', { name: 'Accept' }).click();
  await expect(call).toHaveCount(0);
  await (await projectResource(page, 'Files')).click();
  await expect(page.getByRole('link', { name: 'menu.md' })).toBeVisible();
});
