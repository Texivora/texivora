# Theme and tokens plan

This plan details slice 3 of the [platform-neutral documents plan](platform-neutral-documents.md): a project theme of design tokens, and pages that refer to those tokens instead of repeating raw values. The theme belongs to the project, as confirmed on 2026-12-09, so a project's Web app and Mobile app share it. Slice 4, size-class overrides, builds on this one, and the composable projects plan's slice 3, copying an app, needs both.

## Where things are today

Already in place:
- Version 4 elements carry an `appearance` object: fill, text and border colors as hex strings, border width, one radius, opacity, a font family, size, weight, line height and text alignment (`packages/kernel/src/page-appearance.ts`).
- Stacks carry a gap and padding per side as numbers.
- The page renderer turns appearance into CSS in each page's stylesheet (`packages/page-renderer/src/style.ts`). Studio's canvas uses the same style rules.
- Releases record the renderer version, the document version and the page revisions they were built from, so a live release never changes when the code does.
- The inspector edits each value directly, with a color picker for colors and a select for the font.

The gaps:
1. **No theme.** Nothing is stored above the page. Changing the brand color means editing every element that uses it.
2. **No dark mode for published sites.** A color has one value.
3. **The font list is not the confirmed one.** Decision 6 of the format plan limits fonts to families that native apps can bundle. Today's list has generic families plus Arial, Georgia, Verdana and Trebuchet MS, which can't be bundled.
4. **No letter spacing**, which text styles need.

## Decisions

Confirmed on 2026-12-14, with decision 10 added at confirmation.

1. **Elements refer to tokens by stable ID.** A reference is `{ token: 'tok_…' }`. The token's name is only a label, so renaming a token never rewrites pages. The W3C Design Tokens export uses names, as the format plan asks.
2. **Token references are document version 5.** Version 4 runtimes would reject a token where they expect a number or a color, and a code rollback must still read what was saved. Version 4 converts to version 5 unchanged. Releases already record the document version.
3. **Four token kinds to start:** colors with a light and a dark value, spacing, radii, and text styles. A text style holds a font family, size, weight, line height and letter spacing. Elevation shadows and per-corner radius wait for a later slice, as optional fields.
4. **A text element uses a text style or its own typography, not a mix.** Changing one typography field on a styled element detaches it: the style's values are copied onto the element, then changed. Figma works the same way.
5. **Deleting a token that pages use is refused**, with the list of pages that use it. Detaching every use automatically would write new revisions of other people's pages without them choosing to.
6. **The theme has a draft and an explicit Save, like a page.** Canvases show the draft theme while it is open. A saved theme counts as a change to publish: auto publish republishes, and the publish dialog shows that the live release uses an older theme.
7. **Published sites choose a color scheme:** light, dark, or the visitor's setting. Light is the default, so existing sites don't change. Raw colors stay the same in both schemes, and the theme editor says so.
8. **Every project starts with a theme.** Existing projects get the starter theme in the migration, and new projects get it from the same database trigger that creates the Home page. Existing pages keep their raw values: nothing turns into a token automatically, as the format plan states.
9. **The curated font list is its own step.** It changes the font enum, needs font files served with each site and needs licence checks, so it doesn't belong in the same pull requests as tokens. Until then, text styles use today's font list.
10. **The starter theme can be randomized.** The theme editor has a **Randomize** action that rerolls the starter tokens' values into the draft: a new palette, a roundness and a font pairing with a type scale. Tokens keep their IDs and names, so every element bound to them follows. Tokens the owner added are left alone. The draft is only a draft, so an unwanted roll is discarded by not saving it.

## Design

### Theme document

The kernel adds `projectTheme`, a Zod schema with its own version:

```ts
type ThemeToken<TValue> = { id: TokenId; name: string } & TValue;

type ProjectTheme = {
  version: 1;
  colorScheme: 'light' | 'dark' | 'system';
  colors: ThemeToken<{ light: Color; dark: Color }>[];
  spacing: ThemeToken<{ value: number }>[];
  radii: ThemeToken<{ value: number }>[];
  textStyles: ThemeToken<{
    fontFamily: FontFamily;
    fontSize: number;
    fontWeight: FontWeight;
    lineHeight: number;
    letterSpacing: number;
  }>[];
};
```

Starter tokens also carry a `role`, such as `background`, `primary` or `heading1`, which the randomizer uses to know what each token is for. Tokens the owner adds have no role. Lists keep the order the owner gives them. Names are unique within a kind, and each kind holds at most 100 tokens. Values use the same bounds as raw appearance values.

The starter theme:
- **Colors:** Background, Surface, Text, Muted text, Primary, On primary and Border, with dark values.
- **Spacing:** 4, 8, 12, 16, 24, 32, 48 and 64.
- **Radii:** None, Small (4), Medium (8), Large (16) and Full.
- **Text styles:** Heading 1 to 3, Body, Small and Button.

### Randomizer

`randomizeTheme(theme, random)` in the kernel is a pure function. It takes the random source as an argument, so tests are repeatable.

- **Colors** are generated in OKLCH, where equal steps in lightness look equal. A primary hue is picked, and the neutrals take a faint tint of it. Light and dark values are generated together.
- **Contrast:** Text and Muted text against Background and Surface, and On primary against Primary, must reach WCAG AA (4.5:1) in both schemes. Lightness is adjusted until they do.
- **Roundness** is one of sharp, soft or round, and scales the radius tokens.
- **Typography** picks a heading and a body family from the font list and a type scale ratio (1.2, 1.25 or 1.333), and recalculates the text styles' sizes and line heights.
- **Spacing** is left alone, because it is structure rather than style.

Color math uses [culori](https://culorijs.org), an open-source color library, rather than custom conversion code.

### Token references in pages

In version 5, these fields accept a value or a reference to a token of the matching kind:
- `fill`, `color` and `borderColor`: a color token;
- `radius`: a radius token;
- `gap` and each padding side: a spacing token.

Text elements gain an optional `textStyle` reference. When it is set, the element's own typography fields are ignored and the inspector hides them. Version 5 also adds `letterSpacing` to appearance.

A reference to a token the theme doesn't have still reads, so a page never fails to open. Studio draws it with a fallback (no color, zero, no radius, or the element's own type) and shows a warning in the inspector. Publishing refuses with `theme_token_missing` and names the pages.

### Rendering

The web translator writes the theme's colors as CSS custom properties once per site, in `_site/_theme.css`, under `:root`. For `system` the dark values go in a `prefers-color-scheme: dark` media query; for `dark` they are the only values. Element styles refer to colors with `var(--…)`, so the scheme changes them without new page styles.

Spacing, radii and text styles resolve to their values when a page renders. The height of a content-sized page is computed from its gaps and padding, so those values have to be known then. A saved theme counts as a change to publish anyway (decision 6), so republishing picks up new values. A page without references renders byte for byte as before; snapshot tests check this. The renderer version goes up.

Studio's canvas sets the same variables on the canvas root, from the draft theme when there is one. A Light and Dark switch in the canvas toolbar previews either scheme (`scheme` in the URL search, like other view state).

### Storage and operations

Migration `0017`:
- `project_themes`: the project ID, its current revision and when it changed;
- `theme_revisions`: each saved theme document with its actor and time, checked as valid JSON, like `page_revisions`;
- the starter theme for every existing project, and a trigger for new ones;
- `project_releases.theme_revision`, null for releases made before themes.

Operations:
- `project_theme.read` for anyone who can read the project.
- `project_theme.save` for owners, with the expected revision. It rejects a stale revision, validates the document, refuses to delete a token in use (`theme_token_in_use`), and writes the revision and the audit event `project_theme.saved` in one batch.
- Publishing pins the theme revision in the release, and the release comparison includes it.

Nothing about the theme is trusted from the browser. The draft lives in the Studio session like page drafts, and the server validates every save.

### Studio

- **Theme editor:** a project resource at `/projects/$projectId/theme`, opened from a Theme row in the project sidebar. It can be a tab and can be opened in split view beside a page, so changes are visible as they're made. It has a section per token kind, each with add, rename, reorder and delete, and a live preview of the light and dark values.
- **Token pickers:** each color, radius, gap and padding field in the inspector gets a token button. It lists the tokens of that kind with a preview, plus **Custom value**. A bound field shows the token's name, and **Detach** turns it back into the token's current raw value.
- **Text styles:** text elements get a Text style select above the typography fields. Editing a field detaches the style, as decision 4 says.
- **Missing tokens:** the inspector warns on elements that refer to a token the theme doesn't have, with a button to detach.

## Delivery

Each step is one stacked pull request with its changeset, tests and docs.

1. **Kernel and renderer.** The theme schema, starter theme and randomizer, document version 5 with token references and letter spacing, conversion from version 4, and the web translator's theme stylesheet and variables. Tests: every token kind resolves in light, dark and system schemes, missing tokens fall back, version 4 pages render unchanged, and randomized themes keep their IDs and meet the contrast rules over many seeds.
2. **Storage and operations.** Migration `0017`, the read and save operations with revision checks, audit and the in-use check, and releases pinning the theme. Integration tests cover authorization, stale saves, deleting a token in use and publishing with a missing token.
3. **Theme editor.** The theme route, sidebar row, tab label, split view support, the Randomize action and the canvas light and dark switch. Browser tests edit a color and see it on the canvas, save, reload and publish.
4. **Inspector tokens.** Token pickers, text styles, detaching and missing-token warnings. Browser tests bind a fill and a padding to tokens, change the tokens and see every bound element follow, then detach.

The curated font list (decision 9) follows as its own plan step.

## Status

The decisions were confirmed on 2026-12-14 and recorded in the [decision register](../docs/decisions.md). Step 1 is implemented: the kernel's theme schema, starter theme and randomizer, document version 5 with token references and letter spacing, and the web translator's theme stylesheet (renderer version 7). Colors are published as custom properties; spacing, radii and text styles resolve to values when rendering, because content heights are computed from them. Studio reads token references as their values until its theme arrives in step 3.

Step 2 is implemented. Migration `0017` adds `project_themes`, `theme_revisions` and `project_releases.theme_revision`, gives every existing project the starter theme and adds the `project_starter_theme` trigger for new ones. `project_theme.read` and `project_theme.save` are the operations; a save refuses a stale revision (`theme_conflict`) and a deleted token that a saved page in any of the project's apps uses (`theme_token_in_use`). Saving a page does not check its tokens, so publishing refuses a page with a token the theme lacks (`theme_token_missing`). Each release records the theme revision it was rendered with, the publish dialog counts a newer saved theme as a change, and a theme save republishes every live site of the project that publishes automatically.

Step 3 is implemented. The Theme row in the project sidebar opens `/projects/$projectId/theme`, which is a tab of its own ("Theme · Project theme") and a split view pane (`theme`); beside a page, an unfocused theme pane shows its preview until a click opens the editor. The editor has a section per token kind with add, rename, move up and down and delete, the published color scheme, Randomize, Discard and Save, and a light and a dark preview of the starter roles. Clients see it read-only. The draft lives in the Studio session with the revision it started from, so it survives reloads and counts as an unsaved draft when closing a project; saving from a stale revision is refused. Every canvas in the project draws with the draft: colors as custom properties on the canvas surface, and spacing, radii and text styles resolved through the theme. A header button switches the canvases between light and dark colors, kept in the `scheme` search parameter.

Step 4 is implemented. Fill, text color, border color, corner radius, gap and padding (all sides or each side) have a token button listing the theme's tokens of that kind with a swatch or value. A bound field shows the token's name, and Detach turns it back into the token's current value in the scheme on show. Text gets a Style select above its typography fields; the fields show the style's values, and editing one detaches the style, keeping its values as the element's own (decision 4). An element that refers to a token the theme lacks shows a warning with **Detach missing tokens**, which returns those fields to their defaults. The curated font list (decision 9) remains.

## Risks

- **Finding a token's uses:** the in-use check reads the current revision of every page in the project. Projects are small today. If that changes, a table of references written on save can replace the scan.
- **Dark mode with raw colors:** a site set to follow the visitor shows raw colors unchanged in dark mode, which can look broken. The theme editor warns when pages still use raw colors, and the starter theme makes tokens the easy choice.
- **Inspector clutter:** a token button on every field adds noise. It sits inside each field rather than beside it, and the browser tests check that the inspector still fits the tablet layout.
- **Rollback:** a code rollback must keep the version 5 reader, as with every earlier version.
