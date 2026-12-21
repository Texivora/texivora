# Components and the element action bar plan

This plan changes how builders link data, show lists and design states. It replaces the list links and the inspector's Data links and States sections from steps 5 and 6 of the [page data plan](page-data.md). Variables, queries, state resolution and the state data model stay.

Trying steps 5 and 6 showed that linking and states asked too much of the builder. Values were linked through a template field in the inspector. A list was a container that repeated its contents. States needed a section, a switcher and Show in before anything happened. This plan keeps the same data underneath and changes the workflow:
- Builders design a reusable component once and fill it from data.
- They link values from the selected element on the canvas.
- They change a state only when they want it to look different.

The [component-first workflow](static-site-essentials.md#build-a-dynamic-component) supersedes the typed prop creation and fill setup below. They describe the existing contract and its compatibility behavior. New props are named placeholders owned by one component, with presentation chosen by their placement. A copy connects and shapes its data in the floating action bar and maps the query output to those placeholders.

## Goal

A builder designs a card once, places it, picks **Fill from → posts**, and gets one card per post. Text, images and links take their values from a variable picker on the selected element. The page shows sensible loading, empty and error designs without setup. A state needs attention only when the builder wants to change how it looks.

## Decisions

1. **Components are reusable designs with props.**
   - A builder selects elements and chooses **Make component**. The selection becomes the component's main design, and a copy of it takes the selection's place.
   - Editing the main design updates every copy. A copy changes only its prop values, so the main design always reaches every copy.
   - A component belongs to the app it was made in. The builder can add it to other apps of the project, as a variable's scope reaches more pages. Pages can use the components of their app.
2. **Props come in five kinds: text, link, show/hide, variant and slot.**
   - A **text** prop fills a text inside the component, such as a card's title.
   - A **link** prop holds a URL or a library image. The element that uses it decides how it shows: an image element draws the picture, and an action uses it as where clicking goes. Under the hood both are links, so one kind covers both.
   - A **show/hide** prop shows or hides part of the component, such as a New badge.
   - A **variant** prop picks one of a few named looks, such as a card's size or style. Each option is a design of the component, made of overrides as size classes and states are. Show/hide covers one badge; a variant covers three sizes of the same card.
   - A **slot** prop is a place in the component that each copy fills with its own elements, such as a section's content or a modal's body. Slots are for layout pieces; a card filled from posts does not need one.
   - In the main design, the selected element's action bar turns its text, image or action into a prop, ties its visibility to one, or marks a container as a slot. Variants are added from the component's own action bar.
   - Every field type lands on one of these kinds, so a fill never needs a kind of its own:

     | Field type                            | Prop it fills                                                       |
     | ------------------------------------- | ------------------------------------------------------------------- |
     | Text, long text, number, date, choice | **Text.** The field type decides which display options are offered. |
     | Yes or no                             | **Show/hide**, or **text** to show the word.                        |
     | Choice                                | **Variant**, when its options name the variant's options.           |
     | Image, link                           | **Link.**                                                           |
     | Reference                             | The referenced item's fields, through the same kinds.               |

   - Lists inside one item, such as a post's tags, are a nested fill: a small component inside the card, filled from that list. They are not a prop kind.
   - A raw **number** prop, for elements that use the value itself such as a rating or a progress bar, comes with those elements.
3. **A component copy can be filled from a variable.**
   - **Fill from** in the copy's action bar picks a variable. A one-row variable fills one copy. A list variable shows one copy per item, in a stack whose direction and gap the builder sets.
   - Props are matched to columns by name and type, and the builder can change each match in a popover.
   - Fills replace list links. A container no longer repeats its contents.
4. **Values are linked from the selected element's action bar.**
   - The action bar is a small floating bar beside the selected element on the canvas. It replaces the inspector's Data links and States sections.
   - On a text, a variable picker inserts a value as a chip at the cursor, or at the end when the text is not being edited. The picker also creates a variable.
   - Clicking a chip opens a popover to change its variable and column and how it is shown. The popover offers only display options that fit the column's type: dates get date formats, numbers get decimal places and thousands, and text gets letter case and maximum length. Every type gets a value for when it is empty.
   - On an image, the same picker sets the image and its description.
5. **Dragging a variable onto the canvas is removed.** Its only real use was making a list quickly, and filling a component does that with a design the builder controls.
6. **States are automatic.**
   - Each element has the built-in states that fit its data, with no setup:
     - **Loading** and **Error** for anything linked;
     - **Empty** for a filled list;
     - **Not found** for a one-row variable.
   - **Loading** defaults to a choice of two loaders:
     - **Skeleton**: a shimmering copy of the element at the same size, with text as bars and images as blocks.
     - **Loading indicator**: an icon the builder picks, a spinner by default, centered in the element's box.
   - **Empty** shows a short message in the list's place. **Error** goes to the nearest element with an Error design, ending at the app's Error page, as the page data plan describes.
   - The action bar lists the selected element's states. Picking one shows it on the canvas, and edits then change that state only. **+ Add state…** adds a custom state with a condition.
   - The state the canvas shows stays beside the page name in the project bar, where it says what is shown and returns to Automatic. Choosing an element's state there and in its action bar shows the same thing.
   - The inspector's States section is removed. Show in remains in the data model, set by adding elements while a state is shown and changed from the action bar.
7. **Variable names are words.**
   - A variable can be named in plain words, such as `All posts`. Its name is unique within the project, ignoring case.
   - Studio derives a key from the name, such as `all_posts`, for typed references and state conditions. Links store variable IDs, so renaming a variable never breaks one.
8. **A variable's query opens in the bottom panel.** Editing a variable's query opens the same bottom panel as the Data screen, over the canvas only, so the sidebars do not move.

## Data model

- **Components** are stored per project in a versioned components document, saved with revision checks, authorization and audit like variables:
  - Each component has an ID, a name, a scope (the apps it is available in), its main design and its props.
  - The main design is the component's own tree of page nodes.
  - Props have an ID, a name, a kind and a default value.
- **Elements bind to props.** In the main design, an element can take its text, link or visibility from a prop, and a container can be a slot.
- **Variants** are named options of a variant prop. Each option holds overrides of the main design's elements, applied after size classes and before states.
- **Slots** hold each copy's own elements. A copy stores the elements it puts in each slot as its own child nodes, so they are designed on the canvas like any others.
- **Copies are a new page node type.** A copy node names its component, gives values to its props, and may have a fill:
  - The fill names a variable and maps each prop to a column.
  - A copy takes size, position and appearance like any element, and can have states.
- **Loaders.** Each element can choose its Loading default (`skeleton` or `indicator` with an icon). An element that does not choose uses the nearest ancestor's choice, and the page defaults to skeleton.
- **Variables gain no new fields.** The relaxed name rule is a schema change only; existing names stay valid.
- **List links are removed** in a new page document version. Nothing has been published with data yet, so pages saved with list links lose them on read, and Studio says so, as it does for other conversions.

## Delivery

Each step is one pull request in the stack:
1. **Variable names and the query panel.** Names in plain words with derived keys, the bottom query panel for a variable's query, and dragging variables onto the canvas removed.
2. **The action bar and value chips.** The action bar on the selected element, the variable picker for text and images, chips with type-aware display popovers, and the Data links section removed.
3. **Automatic states.** States in the action bar, the Loading choice between skeleton and indicator with an icon picker, and the States section removed.
4. **Components.**
   - The components document, scopes, and authorization and audit.
   - Making a component and editing its main design.
   - Props and their bindings, and placing copies.
5. **Filling components from variables.** Done. Fill from, prop-to-column matching, lists of copies, nested fills, and list links removed.
6. **Variants and slots.** Variant props with their designed options, choice fields filling them, and slots filled per copy.
7. **The rest of the page data plan's step 6.** Required variables, and each app's Not found and Error pages served by published sites for unknown addresses.

Published data resolution (the page data plan's step 7) follows. It renders components, fills and states in the sites Worker.

## Status

Steps 1 to 5 are done, recorded in the [decision register](../docs/decisions.md). Step 6, variants and slots, is not started and waits until the [static site essentials plan](static-site-essentials.md) is done. Step 7 moved to that plan's step 3. The component editing corrections below are done.

## Completion evidence

### Component editing corrections

The sidebar lists saved components in the selected app, with links to their main designs. Layers and Variables sit beneath the active page, or beneath the component being edited. Data is listed under its Backend part; planned tools are omitted until usable. The action bar and the connected React Flow prop panels stay inside the visible canvas, outside the header and inspector. The panels use a row when the canvas has room and stack when it is narrow.

Props are created inline in a list with a type icon and name. Selecting one opens its name, explicit default, temporary test value and Render on targets. Text, image/link and show/hide use the existing binding contract, and one prop can supply several elements. Test values affect only the current editor and are not saved or published. Unbound props and explicit defaults survive a save. Variants and slots remain step 6; these corrections introduce no document or database migration.

Development sample generation offers AI through OpenRouter's free Gemma model and basic samples. AI receives schema descriptions and an optional brief, never existing item values. Generated values are checked before the existing authorized, revision-checked development write; failures add nothing. Server configuration is described in [development](../docs/development.md#ai-development-samples).

- **Components:** a test edits a main design and checks that every copy changes while each copy keeps its prop values. A cross-project test refuses components of another project, and a scope test refuses components of an app the page is not in.
- **Fills:** a test fills a component from a list and checks one copy per row, each with its own values and states.
- **Variants and slots:** a test changes a copy's variant and checks only that copy's look changes; another puts elements in a slot and checks they stay with their copy when the main design changes.
- **Display options:** a test checks that each column type is offered only its own display options.
- **Loaders:** a browser test checks the skeleton and the spinner while a query is still loading.
- **Browser journey:** make a card component, fill it from a collection's list, design its Empty state, and save and reload.
