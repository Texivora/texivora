import { expect, type Page } from '@playwright/test';

const origin = 'http://localhost:3000';
const password = 'Local-test-password-123!';

// Server-rendered buttons ignore clicks until the page hydrates. Only then do
// the development tools appear. A new server compiles its first page slowly.
export async function waitForHydration(page: Page) {
  await expect(
    page.getByRole('button', {
      name: 'Open TanStack Devtools',
      // An open modal hides the tools from the accessibility tree.
      includeHidden: true,
    }),
  ).toBeAttached({ timeout: 20_000 });
}

// The fast way to get an account. Use signUpWithForm to test the form itself.
export async function signUp(page: Page, email: string, name: string) {
  const response = await page.request.post(`${origin}/api/auth/sign-up/email`, {
    headers: { origin },
    data: { email, name, password },
  });
  expect(response.status(), await response.text()).toBe(200);
  await page.goto(`${origin}/applications`);
  await expect(
    page.getByRole('heading', { name: 'Applications', exact: true }),
  ).toBeVisible();
  await waitForHydration(page);
}

export async function signUpWithForm(page: Page, email: string, name: string) {
  await page.goto('/login');
  await page.getByRole('link', { name: 'New here? Create an account' }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Applications', exact: true }),
  ).toBeVisible();
}

// Opens the form directly. workspaces.spec.ts tests the way to it.
export async function createWorkspace(page: Page, name: string) {
  await page.goto('/workspaces?editor=new');
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(
    page.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();

  return new URL(page.url()).pathname;
}

export async function createApplication(
  page: Page,
  workspaceUrl: string,
  name: string,
) {
  await page.goto(`${workspaceUrl}?panel=create-application`);
  await page.getByLabel('Application name').fill(name);
  await page.getByLabel('External URL').fill('https://example.com');
  await page.getByLabel('Description').fill('A real persisted application.');
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(
    page.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();

  return new URL(page.url()).pathname;
}

export async function pageAction(page: Page, name: string) {
  await page
    .locator('main [data-slot="page-header"]')
    .getByRole('link', { name, exact: true })
    .click();
}
