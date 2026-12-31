import { expect, type Locator, type Page } from '@playwright/test';
import { browserAccount } from '../../scripts/browser-account.mjs';
import { studioOrigin as origin } from '../../scripts/browser-config.mjs';

/** Adds a graph step through the same icon chooser used by pointer and keyboard. */
export async function addQueryStep(
  page: Page,
  chart: Locator,
  after: string,
  kind: string,
) {
  await chart
    .getByRole('button', { name: `Add step after ${after}`, exact: true })
    .click();
  const chooser = page.getByRole('menu', {
    name: 'Choose a query step',
    exact: true,
  });
  await chooser.getByRole('menuitem', { name: kind, exact: true }).click();
  await expect(chooser).toHaveCount(0);
}

/**
 * Opens a query node. The chart moves its nodes after each change, so a click
 * can land beside the node; this clicks until the node opens.
 */
export async function selectQueryStep(chart: Locator, id: string) {
  const node = chart.locator(`.react-flow__node[data-id="${id}"]`);
  await expect(async () => {
    await node.click({ timeout: 2000 });
    await expect(
      node.getByRole('button', { name: 'Collapse query node' }),
    ).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15_000 });
}

/**
 * Replaces the text of a SQL editor by typing. The editor reads the selection
 * a moment after it changes, so `fill` can insert beside the old text.
 */
export async function writeSql(editor: Locator, text: string) {
  const { keyboard } = editor.page();
  await editor.click();
  await keyboard.press('ControlOrMeta+A');
  await keyboard.type(text);
  await keyboard.press('Escape');
}

// Wait for Studio itself, independently of optional lazy development tools.
export async function waitForHydration(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true', {
    timeout: 20_000,
  });
}

// Seed feature-test accounts; signUpWithForm exercises the real signup flow.
export async function createAccount(
  page: Page,
  email: string,
  name: string,
  options?: { autosave?: boolean },
) {
  await page.context().addCookies([
    {
      name: 'better-auth.session_token',
      value: await browserAccount(email, name, options),
      url: origin,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  await page.goto(`${origin}/projects`, { waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('tab', { name: 'Projects', exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await waitForHydration(page);
}

export async function signUpWithForm(page: Page, email: string, name: string) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.getByRole('link', { name: 'New here? Create an account' }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await waitForHydration(page);
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill('Local-test-password-123!');
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Texivora Studio', exact: true }),
  ).toBeVisible({ timeout: 20000 });
}

// Opens the form directly. workspaces.spec.ts tests the way to it.
export async function createWorkspace(page: Page, name: string) {
  await page.goto('/workspaces?editor=new', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await expect(
    page.getByRole('button', { name: 'Save workspace', exact: true }),
  ).toBeEnabled();
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(
    page.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible({ timeout: 20000 });

  return new URL(page.url()).pathname;
}

export async function createApplication(
  page: Page,
  workspaceUrl: string,
  name: string,
  start = 'web-app-with-backend',
) {
  await page.goto(`${workspaceUrl}?panel=create-project&start=${start}`, {
    waitUntil: 'domcontentloaded',
  });
  await waitForHydration(page);
  await page
    .locator(`[data-workspace-id="${workspaceUrl.split('/').at(-1)}"]`)
    .click();
  await page.getByLabel('Project name').fill(name);
  await page.getByLabel('Description').fill('A real persisted application.');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(
    page.getByRole('form', { name: 'Page editor', exact: true }),
  ).toBeVisible({ timeout: 20000 });

  return new URL(page.url()).pathname;
}

export async function pageAction(page: Page, name: string) {
  if (name === 'Manage project' || name === 'Share project') {
    await page
      .locator('main [data-slot="page-header"]')
      .getByRole('button', { name: 'Project actions', exact: true })
      .click();
    await page.getByRole('menuitem', { name, exact: true }).click();

    return;
  }

  await page
    .locator('main [data-slot="page-header"]')
    .getByRole('link', { name, exact: true })
    .click();
}

/** A page's width in logical pixels, whatever its frame. */
export async function pageWidth(root: Locator) {
  return root.evaluate((element) => (element as HTMLElement).offsetWidth);
}

/**
 * The element the canvas has selected last, or null. Selection lives in the
 * Studio session, not the URL, so it is read from the canvas.
 */
export async function selectedNodeId(page: Page) {
  const ids = await page
    .getByLabel('Page canvas', { exact: true })
    .locator('[data-element-id][data-selected]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-element-id')),
    );

  return ids.at(-1) ?? null;
}

export async function placeElement(
  page: Page,
  type: 'Rectangle' | 'Circle' | 'Text',
  x = 60,
  y = 70,
  width = 200,
  height = 100,
) {
  const previousId = await selectedNodeId(page);
  await page.getByRole('button', { name: type, exact: true }).click();
  const rootElement = page
    .getByLabel('Page canvas', { exact: true })
    .locator('[data-element-id="root"]');
  const root = await rootElement.boundingBox();
  const scale = root!.width / (await pageWidth(rootElement));
  await page.mouse.move(root!.x + x * scale, root!.y + y * scale);
  await page.mouse.down();
  await page.mouse.move(
    root!.x + (x + width) * scale,
    root!.y + (y + height) * scale,
    { steps: 5 },
  );
  await page.mouse.up();
  await expect(
    page.getByRole('button', { name: 'Select', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => selectedNodeId(page)).not.toBe(previousId);
}

// Sidebar state lasts for the browser tab, so an earlier test step may have hidden it.
export async function showProjectTools(page: Page) {
  const toggle = page.getByRole('button', {
    name: 'Toggle project sidebar',
    exact: true,
  });
  const tools = page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });

  await expect(async () => {
    if ((await toggle.getAttribute('aria-pressed')) !== 'true') {
      await toggle.click();
    }

    await expect(tools).toBeVisible({ timeout: 2_000 });
  }).toPass();
}

/** What the menu beside a project's name leads to, such as Theme. */
export async function projectResource(page: Page, name: string) {
  await showProjectTools(page);
  const button = page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('button', { name: 'Project resources', exact: true });

  const menu = page.getByRole('dialog', {
    name: 'Project resources',
    exact: true,
  });
  // After a reload this part of the page can take clicks later than Studio.
  await expect(async () => {
    if (!(await menu.isVisible())) {
      await button.click();
    }

    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass();

  return menu.getByRole('link', { name, exact: true });
}

/** Starts a collection from the sidebar, where the Backend begins closed. */
export async function startCollection(page: Page) {
  await showProjectTools(page);
  const tools = page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });
  await tools.getByRole('button', { name: 'Backend', exact: true }).click();
  await tools
    .getByRole('link', { name: 'Add collection', exact: true })
    .click();
}

/**
 * Closes the publishing dialog that Studio opens after the first save of a
 * project that was never published.
 */
export async function dismissPublishOffer(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
}

/**
 * New pages stack their children vertically. Tests that place elements by
 * position switch the page to free placement first.
 */
export async function freePage(page: Page) {
  await page
    .getByRole('complementary', { name: 'Element inspector', exact: true })
    .getByRole('radio', { name: 'Free position', exact: true })
    .click();
}

/** A file a test drops from the computer. */
export type DroppedFile = { name: string; mimeType: string; buffer: Buffer };

/**
 * Drags files from the computer over a target and drops them there, the way
 * the browser does. `whileOver` runs while they are still over the target.
 */
export async function dropFiles(
  target: Locator,
  files: DroppedFile[],
  whileOver?: () => Promise<void>,
) {
  const dataTransfer = await target.page().evaluateHandle(
    (items) => {
      const transfer = new DataTransfer();

      for (const item of items) {
        const bytes = Uint8Array.from(atob(item.base64), (character) =>
          character.charCodeAt(0),
        );
        transfer.items.add(new File([bytes], item.name, { type: item.type }));
      }

      return transfer;
    },
    files.map((file) => ({
      name: file.name,
      type: file.mimeType,
      base64: file.buffer.toString('base64'),
    })),
  );

  await target.dispatchEvent('dragenter', { dataTransfer });
  await target.dispatchEvent('dragover', { dataTransfer });
  await whileOver?.();
  await target.dispatchEvent('drop', { dataTransfer });
}

// Wrangler keeps the email Studio sends in its Local Explorer instead of delivering it.
const sentEmail = `${origin}/cdn-cgi/local/explorer/api/local/email/sending`;

/** The Studio link in the newest email to `email` with this subject. */
export async function emailLink(page: Page, email: string, subject: string) {
  async function findMessage() {
    const response = await page.request.get(`${sentEmail}?per_page=100`);
    const data = await response.json();

    return data.result?.find(
      (message: { subject: string; to: string[] }) =>
        message.subject === subject &&
        message.to.some((recipient) => recipient.includes(email)),
    );
  }

  await expect.poll(async () => Boolean(await findMessage())).toBe(true);
  const message = await findMessage();
  const response = await page.request.get(sentEmail, {
    params: { email_id: message.messageId },
  });
  const body = await response.json();
  const link = body.result?.text?.match(/https?:\/\/\S+/)?.[0];

  if (!link || new URL(link).origin !== origin) {
    throw new Error('Email did not contain an application link.');
  }

  return link;
}

/** Chooses the Data screen's data from the environments menu in the project bar. */
export async function chooseDataEnvironment(
  page: Page,
  name: 'Live' | 'Development',
) {
  await page.getByRole('button', { name: /^Data environment: / }).click();
  await page
    .getByRole('menuitemradio', { name: new RegExp(`^${name}`) })
    .click();
  await expect(
    page.getByRole('button', { name: `Data environment: ${name}` }),
  ).toBeVisible();
}

/**
 * Makes the plugin that draws Studio's name on the home screen fail, until
 * `brandingFails` is gone from the session. The browser may keep the script.
 */
export async function breakBranding(page: Page) {
  await page.evaluate(() => sessionStorage.setItem('brandingFails', 'yes'));
  await page.route('**/assets/studio-plugins-*.js', async (route) => {
    const response = await route.fetch();
    const code = await response.text();

    await route.fulfill({
      response,
      body: code.replace(
        /(["`'])Texivora Studio\1/,
        '(()=>{if(globalThis.sessionStorage?.getItem("brandingFails"))throw new Error("The name is missing");return "Texivora Studio"})()',
      ),
    });
  });
}
