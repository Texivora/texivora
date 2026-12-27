import { expect, type Page, test } from '@playwright/test';
import { createAccount, createWorkspace, signUpWithForm } from './helpers';

function email() {
  return `feedback-${crypto.randomUUID()}@example.test`;
}

async function openFeedback(page: Page) {
  await createAccount(page, email(), 'Feedback Tester');
  // The development tools cover the corner that the feedback panel uses.
  await page.addStyleTag({
    content: '[data-testid="tanstack_devtools"] { display: none !important; }',
  });
}

function annotations(page: Page) {
  return page.evaluate(() => {
    const saved = localStorage.getItem(
      `texivora-feedback:page:${location.pathname}`,
    );

    return saved ? JSON.parse(saved).annotations : [];
  });
}

async function saveNote(page: Page, note: string) {
  await page.getByLabel('Annotation note').fill(note);
  await page.getByRole('button', { name: /^Save note/ }).click();
  await expect(page.getByLabel('Annotation note')).toHaveCount(0);
}

function accountKeys(page: Page) {
  return page.evaluate(() =>
    Object.keys(localStorage).filter((key) => key.startsWith('texivora-')),
  );
}

async function addNote(page: Page) {
  await page.getByRole('button', { name: 'Annotate this page' }).click();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await saveNote(page, 'Private note');
  expect(await annotations(page)).toHaveLength(1);
}

test('signing out removes everything the account kept in the browser', async ({
  page,
}) => {
  await openFeedback(page);
  await addNote(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect.poll(() => accountKeys(page)).toEqual([]);
});

test('another account never sees what an expired session left behind', async ({
  page,
}) => {
  await openFeedback(page);
  await addNote(page);
  // A session that ends without signing out.
  await page.context().clearCookies();
  await signUpWithForm(page, email(), 'Feedback Tester');
  await expect.poll(() => accountKeys(page)).toEqual(['texivora-account']);
});

test('a page opened by one account reloads for another', async ({
  page,
  context,
}) => {
  await page.clock.install();
  await openFeedback(page);
  await addNote(page);
  await page.keyboard.press('Escape');
  const name = `Private workspace ${crypto.randomUUID().slice(0, 8)}`;
  await createWorkspace(page, name);
  await expect(page.getByText(name).first()).toBeVisible();

  // No page has changed since this load when the other account signs in.
  await page.reload();
  await expect(page.getByText(name).first()).toBeVisible();
  const other = await context.newPage();
  await context.clearCookies();
  await createAccount(other, email(), 'Feedback Tester');
  await expect.poll(() => accountKeys(other)).toEqual(['texivora-account']);

  // The first tab notices once its saved session is checked again.
  await page.clock.fastForward(31_000);
  const reloaded = page.waitForEvent('load');
  await page.getByRole('link', { name: 'Projects' }).first().click();
  await reloaded;
  await expect(
    page.getByRole('button', { name: 'Account menu' }),
  ).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);
  await page.getByRole('link', { name: 'Workspaces' }).first().click();
  await expect(page).toHaveURL(/\/workspaces/);
  await expect(page.getByText(name)).toHaveCount(0);
});

test('a page whose session expired reloads at sign-in', async ({
  page,
  context,
}) => {
  await page.clock.install();
  await openFeedback(page);
  await page.evaluate(() => Object.assign(window, { isFirstLoad: true }));
  await context.clearCookies();
  await page.clock.fastForward(31_000);
  await page.getByRole('link', { name: 'Workspaces' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => 'isFirstLoad' in window)).toBe(false);
});
