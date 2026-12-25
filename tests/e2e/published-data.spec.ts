import { expect, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  chooseDataEnvironment,
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
  showProjectTools,
  waitForHydration,
  writeSql,
} from './helpers';
import { pressKeybinding } from './keybindings';

test('a published site shows published items, never samples, and follows them', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `published-data-${crypto.randomUUID()}@example.test`,
    'Content owner',
  );
  const workspace = await createWorkspace(page, 'Content workspace');
  const pageUrl = await createApplication(page, workspace, 'Blog');

  // A collection, which starts with development samples.
  await showProjectTools(page);
  const tools = page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });
  await tools.getByRole('link', { name: 'Data', exact: true }).click();
  await page.getByRole('link', { name: 'New collection', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'New collection', exact: true })
    .getByRole('button', { name: 'Create collection', exact: true })
    .click();
  const posts = page.getByRole('region', { name: 'Posts', exact: true });
  await expect(posts.getByRole('link', { name: 'New item' })).toBeVisible();
  const dataUrl = page.url();

  // A component filled from it.
  await page.goto(pageUrl);
  await waitForHydration(page);
  await showProjectTools(page);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const actions = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  await placeElement(page, 'Rectangle', 60, 60, 300, 180);
  await actions
    .getByRole('button', { name: 'Make component', exact: true })
    .click();
  await actions.getByRole('tab', { name: 'Props', exact: true }).click();
  const props = page.getByRole('dialog', { name: 'Props', exact: true });
  await props
    .getByRole('button', { name: 'Create a prop', exact: true })
    .click();
  await props
    .getByRole('textbox', { name: 'New prop name', exact: true })
    .fill('Title');
  await props.getByRole('button', { name: 'Add prop', exact: true }).click();
  const text = canvas
    .locator('[data-prop-target][data-element-type="text"]')
    .first();
  await expect(text).toHaveCount(0);
  const copy = canvas.locator('[data-element-type="component"]').first();
  const copyBox = (await copy.boundingBox())!;
  const popoverBox = (await props.boundingBox())!;
  await props.getByRole('button', { name: 'Title', exact: true }).hover();
  await page.mouse.down();
  const overlapLeft = Math.max(copyBox.x, popoverBox.x);
  const overlapRight = Math.min(
    copyBox.x + copyBox.width,
    popoverBox.x + popoverBox.width,
  );
  const x =
    overlapRight > overlapLeft
      ? (overlapLeft + overlapRight) / 2
      : copyBox.x + copyBox.width / 4;
  const y = copyBox.y + copyBox.height / 3;
  await page.mouse.move(x, y, { steps: 10 });
  await page.mouse.move(x, y);
  await page.mouse.up();
  await expect(text).toHaveText('Title');
  await expect
    .poll(async () => (await text.boundingBox())?.x)
    .toBeCloseTo(x, -1);
  await expect
    .poll(async () => (await text.boundingBox())?.y)
    .toBeCloseTo(y, -1);
  // The placed prop is an element like any other: it is selected, and moves,
  // resizes and takes styles without opening the component.
  await expect(text).toHaveAttribute('data-selected');
  await page.keyboard.press('Escape');
  await expect(props).toHaveCount(0);
  const placed = (await text.boundingBox())!;
  await text.hover();
  await page.mouse.down();
  await page.mouse.move(
    placed.x + placed.width / 2 - 30,
    placed.y + placed.height / 2 + 40,
    { steps: 10 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => (await text.boundingBox())!.y)
    .toBeGreaterThan(placed.y + 20);
  const handle = (await text.locator('[data-resize="e"]').boundingBox())!;
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handle.x + 24, handle.y, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => (await text.boundingBox())!.width)
    .toBeGreaterThan(placed.width + 8);
  await page.getByLabel('Font size', { exact: true }).fill('24');
  await expect(text).toHaveCSS('font-size', '24px');
  // A prop goes between words, where its name cannot be edited as text.
  await page.getByLabel('Text content', { exact: true }).fill('Post: {Title}');
  await expect(text).toHaveText('Post: Title');
  const badge = text.getByRole('button', { name: 'Prop Title', exact: true });
  await expect(badge).toHaveText('Title');
  // Opening another tab keeps the placed prop.
  await actions.getByRole('tab', { name: 'Connect data', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Connect data', exact: true })
    .getByRole('combobox', { name: 'Data source', exact: true })
    .click();
  await page.getByRole('option', { name: 'Posts', exact: true }).click();
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  await expect(
    canvas.getByText('Repeating data', { exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await actions
    .getByRole('link', { name: 'Hide repeated items', exact: true })
    .click();
  await expect(canvas.getByText('Title 2', { exact: true })).toHaveCount(0);
  await actions
    .getByRole('link', { name: 'Show repeated items', exact: true })
    .click();
  await expect(canvas.getByText('Title 2', { exact: true })).toBeVisible();
  // Each prop shows its name or a sample, whatever the others show.
  await badge.click();
  const shown = page.getByRole('radiogroup', { name: 'Show as', exact: true });
  await shown.getByRole('radio', { name: 'Name', exact: true }).click();
  await expect(text).toHaveText('Post: Title');
  await shown.getByRole('radio', { name: 'Sample', exact: true }).click();
  await expect(text).toHaveText('Post: Title 1');
  await page.keyboard.press('Escape');
  await actions.getByRole('tab', { name: 'Connect data', exact: true }).click();
  const connection = page.getByRole('dialog', {
    name: 'Connect data',
    exact: true,
  });
  const titleSource = connection.getByRole('combobox', { name: 'Title from' });
  await titleSource.click();
  await page.getByRole('option', { name: 'Summary', exact: true }).click();
  await expect(
    canvas.getByText('Sample summary for item 1.', { exact: true }),
  ).toBeVisible();
  await titleSource.click();
  await page.getByRole('option', { name: 'Title', exact: true }).click();
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  // How many copies share a row, and how many rows show, is set here too.
  await connection.getByRole('radio', { name: 'Across', exact: true }).click();
  await connection.getByLabel('Per row', { exact: true }).fill('2');
  await expect(canvas.getByText('Title 3', { exact: true })).toBeVisible();
  await connection.getByLabel('Rows', { exact: true }).fill('1');
  await expect(canvas.getByText('Title 2', { exact: true })).toBeVisible();
  await expect(canvas.getByText('Title 3', { exact: true })).toHaveCount(0);
  await connection.getByLabel('Rows', { exact: true }).fill('');
  await connection
    .getByRole('link', { name: 'Filter, sort, or edit query' })
    .click();
  const query = page.getByRole('region', { name: /^posts query$/i });
  await expect(query).toBeVisible();
  await query.getByRole('tab', { name: 'SQL', exact: true }).click();
  await writeSql(
    query.getByRole('textbox', { name: 'Query SQL', exact: true }),
    "SELECT * FROM posts WHERE Title != 'Title 2' AND (:title IS NULL OR Title = :title) ORDER BY Title DESC",
  );
  await expect(canvas.getByText('Title 2', { exact: true })).toHaveCount(0);
  await expect(canvas.getByText('Title 3', { exact: true })).toBeVisible();
  await query.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Close query dock' }).click();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);

  // Published, the site has none of the samples the canvas shows.
  const slug = `blog-${crypto.randomUUID().slice(0, 8)}`;
  await page.getByRole('button', { name: /^Publish/ }).click();
  const publish = page.getByRole('dialog', { name: 'Publish' });
  await publish.getByLabel('Site address').fill(slug);
  await publish.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();
  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  await expect(site.locator('.page')).toBeVisible();
  await expect(site.getByText(/Title \d/)).toHaveCount(0);
  // Little content does not scroll, however tall the canvas frame was.
  expect(
    await site.evaluate(
      () => document.documentElement.scrollHeight <= window.innerHeight,
    ),
  ).toBe(true);

  // Publishing an item updates the site without publishing it again.
  await page.goto(dataUrl);
  await waitForHydration(page);
  await chooseDataEnvironment(page, 'Live');
  await posts.getByRole('link', { name: 'New item' }).click();
  await page
    .getByRole('complementary', { name: 'New Posts item' })
    .getByLabel('Title (required)')
    .fill('Real post');
  await page
    .getByRole('complementary', { name: 'New Posts item' })
    .getByRole('button', { name: 'Save and publish' })
    .click();
  await page
    .getByRole('alertdialog', { name: 'Edit live data?' })
    .getByRole('button', { name: 'Continue editing live data' })
    .click();
  await expect(
    page
      .getByRole('complementary', { name: 'Real post' })
      .getByText('Published', { exact: true }),
  ).toBeVisible();
  await site.reload();
  const post = site.getByText('Post: Real post', { exact: true });
  await expect(post).toBeVisible();

  // The address can ask for some of them, and the page keeps its design.
  const design = await post.evaluate((node) => getComputedStyle(node).fontSize);
  await site.goto(`${new URL(site.url()).origin}/?title=Other`);
  await expect(site.locator('.page')).toBeVisible();
  await expect(post).toHaveCount(0);
  await site.goto(`${new URL(site.url()).origin}/?title=Real+post`);
  await expect(post).toHaveCSS('font-size', design);

  // Erasing a removed field first names the releases that show it.
  await site.goto(new URL(site.url()).origin);
  await expect(post).toBeVisible();
  await page.getByRole('button', { name: 'Close item' }).click();
  const fields = page.getByRole('dialog', { name: 'Edit Posts' });
  await posts.getByRole('link', { name: 'Fields' }).click();
  await fields.getByRole('button', { name: 'Remove field 1' }).click();
  await fields.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(fields).toHaveCount(0);
  await posts.getByRole('link', { name: 'Fields' }).click();
  await fields
    .getByRole('button', { name: 'Erase the values of Title' })
    .click();
  await expect(fields.getByText(/release 1 \(live\)$/)).toBeInViewport();
  await fields.getByRole('button', { name: 'Erase Title for good' }).click();
  await expect(fields.getByText(/Values erased/)).toBeVisible();
  await site.reload();
  await expect(site.locator('.page')).toBeVisible();
  await expect(post).toHaveCount(0);
});

test('a prop mapped to an image field shows its image, in that copy only', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `image-props-${crypto.randomUUID()}@example.test`,
    'Image props owner',
  );
  const workspace = await createWorkspace(page, 'Image props workspace');
  const pageUrl = await createApplication(page, workspace, 'Gallery');
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();
  await page.getByRole('link', { name: 'New collection', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New collection' });
  await dialog.getByRole('button', { name: 'Create collection' }).click();
  await expect(dialog).toHaveCount(0);

  // The first development item gets a cover.
  const row = page
    .getByRole('region', { name: 'Posts', exact: true })
    .getByRole('row')
    .nth(1);
  await row.hover();
  await row.getByText('Open', { exact: true }).click();
  await page.getByText('Choose image', { exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page
    .getByRole('dialog', { name: 'Image library' })
    .getByRole('button', { name: /upload/i })
    .click();
  await (await chooser).setFiles({
    name: 'Cover.png',
    mimeType: 'image/png',
    // A 2×1 PNG.
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DAwMDAwAAADQEB/pVY9iEAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await expect(page.getByText('Replace image', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row.locator('img')).toBeVisible();

  await page.goto(pageUrl);
  await waitForHydration(page);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const actions = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  await placeElement(page, 'Rectangle', 60, 60, 300, 260);
  await actions
    .getByRole('button', { name: 'Make component', exact: true })
    .click();
  await actions.getByRole('tab', { name: 'Props', exact: true }).click();
  const props = page.getByRole('dialog', { name: 'Props', exact: true });
  await props
    .getByRole('button', { name: 'Create a prop', exact: true })
    .click();
  await props
    .getByRole('textbox', { name: 'New prop name', exact: true })
    .fill('Picture');
  await props.getByRole('button', { name: 'Add prop', exact: true }).click();
  const copy = canvas.locator('[data-element-type="component"]').first();
  const box = (await copy.boundingBox())!;
  await props.getByRole('button', { name: 'Picture', exact: true }).hover();
  await page.mouse.down();
  await page.mouse.move(box.x + 20, box.y + 20, { steps: 10 });
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.up();
  await expect(
    canvas.locator('[data-prop-target][data-element-type="text"]'),
  ).toHaveText('Picture');

  await page.keyboard.press('Escape');
  await actions.getByRole('tab', { name: 'Connect data', exact: true }).click();
  const connection = page.getByRole('dialog', {
    name: 'Connect data',
    exact: true,
  });
  await connection.getByRole('combobox', { name: 'Data source' }).click();
  await page.getByRole('option', { name: 'Posts', exact: true }).click();
  const source = connection.getByRole('combobox', { name: 'Picture from' });
  await source.click();
  await page.getByRole('option', { name: 'Cover', exact: true }).click();
  const image = canvas.locator('[data-element-type="image"] img');
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBe(2);

  // A second copy mapped to words leaves the first one's image alone.
  await actions.getByRole('tab', { name: 'Connect data', exact: true }).click();
  await expect(connection).toHaveCount(0);
  await canvas
    .locator('[data-element-id="root"]')
    .click({ position: { x: 10, y: 380 } });
  await copy.click({ position: { x: 5, y: 5 } });
  await pressKeybinding(page, 'Mod+D');
  await expect(image).toHaveCount(2);
  await actions.getByRole('tab', { name: 'Connect data', exact: true }).click();
  await source.click();
  await page.getByRole('option', { name: 'Title', exact: true }).click();
  const words = canvas.getByText('Title 1', { exact: true });
  await expect(words).toBeVisible();
  await expect(image).toHaveCount(1);

  // Both stay that way once saved, and the first can go back to words.
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(words).toBeVisible();
  await expect(image).toHaveCount(1);
  await copy.click({ position: { x: 5, y: 5 } });
  await actions.getByRole('tab', { name: 'Connect data', exact: true }).click();
  await source.click();
  await page.getByRole('option', { name: 'Title', exact: true }).click();
  await expect(words).toHaveCount(2);
  await expect(image).toHaveCount(0);
});
