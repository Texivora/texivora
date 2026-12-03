import { expect, type Page, test } from '@playwright/test';

async function signUp(page: Page) {
  await page.goto('/signup');
  await page.getByLabel('Your name').fill('Feedback Tester');
  await page
    .getByLabel('Email address')
    .fill(`feedback-${crypto.randomUUID()}@example.test`);
  await page.getByLabel('Password').fill('Local-test-password-123!');
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Annotate this page' }),
  ).toBeVisible();
}

async function openFeedback(page: Page) {
  await signUp(page);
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

test('feedback tooltips and menus appear above the panel', async ({ page }) => {
  await openFeedback(page);
  await page.getByRole('button', { name: 'Open feedback' }).click();
  const panel = page.getByRole('region', { name: 'Feedback' });
  await panel.getByRole('button', { name: /^Annotate/ }).hover();
  const tooltip = page.locator('[data-slot="tooltip-content"]');
  await expect(tooltip).toContainText('Add notes to parts of this page');
  // Radix moves the tooltip into place before it can be measured.
  await expect
    .poll(() =>
      tooltip.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const top = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );

        return top !== null && element.contains(top);
      }),
    )
    .toBe(true);
  await page.screenshot({ path: 'test-results/feedback-tooltip.png' });

  await panel.getByRole('button', { name: 'More actions' }).click();
  const item = page.getByRole('menuitem', { name: /^Clear all/ });
  await expect(item).toBeVisible();
  await expect
    .poll(() =>
      item.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const top = document.elementsFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        );
        const menu = element.closest('[role="menu"]');

        return top[0] !== undefined && Boolean(menu?.contains(top[0]));
      }),
    )
    .toBe(true);
});

test('the toolbar annotates the entire page', async ({ page }) => {
  await openFeedback(page);
  await page.getByRole('button', { name: 'Annotate this page' }).click();
  const toolbar = page.getByRole('toolbar', { name: 'Annotation tools' });
  await toolbar.getByRole('button', { name: 'Entire page' }).click();
  await expect(page.getByLabel('Annotation note')).toBeInViewport();
  await page.screenshot({ path: 'test-results/feedback-page.png' });
  await saveNote(page, 'The whole page is too busy');
  expect(await annotations(page)).toMatchObject([
    {
      selector: 'body',
      label: 'Entire page',
      note: 'The whole page is too busy',
    },
  ]);
  await expect(
    page.getByRole('button', { name: 'Edit annotation 1' }),
  ).toHaveCount(1);
});

test('several elements share one note', async ({ page }) => {
  await openFeedback(page);
  await page.getByRole('button', { name: 'Annotate this page' }).click();
  const toolbar = page.getByRole('toolbar', { name: 'Annotation tools' });
  const add = toolbar.getByRole('button', { name: /^Add note/ });
  await expect(add).toHaveCount(0);
  const help = page.locator('[data-slot="tooltip-content"]', {
    hasText: /Hold .+ and click to select several elements/,
  });
  await page.mouse.move(700, 450);
  await expect(help).toBeVisible();
  await page.screenshot({ path: 'test-results/feedback-help.png' });

  const heading = page.getByRole('heading', {
    name: 'Applications',
    exact: true,
  });
  const account = page.getByRole('button', { name: 'Account menu' });
  const switcher = page.getByRole('button', { name: 'Switch workspace' });
  // The bar covers the page title until it is moved.
  await toolbar.getByRole('button', { name: 'Move to the bottom' }).click();
  await page.keyboard.down('ControlOrMeta');
  await heading.click();
  await account.click();
  await switcher.click();
  await expect(add).toHaveText('Add note (3)');
  await expect(page.getByRole('menu')).toHaveCount(0);

  // Clicking again takes an element out.
  await switcher.click();
  await expect(add).toHaveText('Add note (2)');
  await page.keyboard.up('ControlOrMeta');
  await expect(help).toHaveCount(0);
  await expect(page.locator('[data-feedback-outline="selected"]')).toHaveCount(
    2,
  );
  await page.screenshot({ path: 'test-results/feedback-several.png' });

  await add.click();
  await saveNote(page, 'Make these match');
  const saved = await annotations(page);
  expect(saved).toHaveLength(1);
  expect(saved[0].note).toBe('Make these match');
  expect(saved[0].label).toContain('2 elements: ');
  expect(saved[0].selector.split(', ')).toHaveLength(2);
  const pins = page.getByRole('button', { name: 'Edit annotation 1' });
  await expect(pins).toHaveCount(2);
  await expect(add).toHaveCount(0);

  await expect
    .poll(() =>
      page.evaluate(() => {
        const layout = localStorage.getItem(
          `texivora-feedback:layout:${location.pathname}`,
        );

        return layout
          ? Object.values(JSON.parse(layout).rects as object[][])[0]?.length
          : 0;
      }),
    )
    .toBe(2);

  // Either pin opens the same note.
  await pins.last().click();
  await expect(page.getByLabel('Annotation note')).toHaveValue(
    'Make these match',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Annotation note')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(toolbar).toHaveCount(0);
});

test('one element opens its note right away, also on phones', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFeedback(page);
  await page.getByRole('button', { name: 'Annotate this page' }).click();
  const toolbar = page.getByRole('toolbar', { name: 'Annotation tools' });
  const box = await toolbar.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  await page.screenshot({ path: 'test-results/feedback-mobile.png' });
  await toolbar.getByRole('button', { name: 'Move to the bottom' }).click();
  await page
    .getByRole('heading', { name: 'Applications', exact: true })
    .click();
  await saveNote(page, 'Bigger title');
  expect(await annotations(page)).toHaveLength(1);
});

test('holding the key adds elements to an open note', async ({ page }) => {
  await openFeedback(page);
  await page.getByRole('button', { name: 'Annotate this page' }).click();
  const toolbar = page.getByRole('toolbar', { name: 'Annotation tools' });
  await toolbar.getByRole('button', { name: 'Move to the bottom' }).click();
  const account = page.getByRole('button', { name: 'Account menu' });
  const switcher = page.getByRole('button', { name: 'Switch workspace' });
  const note = page.getByLabel('Annotation note');
  const outlines = page.locator('[data-feedback-outline="selected"]');
  await switcher.click();
  await note.fill('Keep this text');
  await account.click({ modifiers: ['ControlOrMeta'] });
  await expect(outlines).toHaveCount(2);
  await expect(note).toHaveValue('Keep this text');
  await saveNote(page, 'Keep this text');
  expect((await annotations(page))[0].selector.split(', ')).toHaveLength(2);

  // A saved note can lose an element again.
  await page.getByRole('button', { name: 'Edit annotation 1' }).last().click();
  await account.click({ modifiers: ['ControlOrMeta'] });
  await expect(outlines).toHaveCount(1);
  await page.getByRole('button', { name: /^Save note/ }).click();
  await expect(note).toHaveCount(0);
  const saved = await annotations(page);
  expect(saved).toHaveLength(1);
  expect(saved[0].selector.split(', ')).toHaveLength(1);

  // Without the key, a click starts another note.
  await account.click();
  await expect(note).toHaveValue('');
  await expect(outlines).toHaveCount(1);
});

test('escape stops annotating while the help is open', async ({ page }) => {
  await openFeedback(page);
  await page.getByRole('button', { name: 'Annotate this page' }).click();
  await page.mouse.move(700, 450);
  await expect(
    page.locator('[data-slot="tooltip-content"]', { hasText: 'Hold' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('toolbar', { name: 'Annotation tools' }),
  ).toHaveCount(0);
});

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
  await signUp(page);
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
  await page.goto('/workspaces?editor=new');
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(page.getByText(name).first()).toBeVisible();

  // No page has changed since this load when the other account signs in.
  await page.reload();
  await expect(page.getByText(name).first()).toBeVisible();
  const other = await context.newPage();
  await context.clearCookies();
  await signUp(other);
  await expect.poll(() => accountKeys(other)).toEqual(['texivora-account']);

  // The first tab notices once its saved session is checked again.
  await page.clock.fastForward(31_000);
  const reloaded = page.waitForEvent('load');
  await page.getByRole('link', { name: 'Applications' }).first().click();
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
