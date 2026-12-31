# Content for clients plan

Step 13 of the [plugin-first plan](plugin-first-studio.md#order). Agreed on 2026-12-31.

## Where things are

Someone makes a site for a client, who then only wants to change what it says. The Editor role could change items of collections and nothing else, so every word on a page was a job for whoever designs it. A client who opened a project saw a screen that said nothing.

## Goal

A client opens a project and finds what they can change, in plain fields. They can't break the design, whatever they do.

## Decisions

- **Changing what a page says is an action of its own,** beside changing the page. A role can have it without the other. The usual Editor role has it, with images and items.
- **The server keeps the design as it is.** Studio sends which words and images are new, and never a page. So nothing else can change, also when someone doesn't use Studio.
- **Everything on a page is there without setting it up.** The designer marks nothing. A text that comes from data is not there, as it is changed where the data is.
- **What an owner locked can't be changed there,** though what is around it can. What they hid from the role is not there at all.
- **Names come from the designer.** A field is called what its element is called, under the part of the page that it is in.
- **Links stay links.** A text with a link in it has a field for each piece, so the words change and where it leads doesn't.
- **They see the page while they write.** It is drawn like the published one, with what is not saved yet.
- **Two people can change one page.** What someone wrote stays when somebody else saves first, and is saved on top of that.
- **Their sidebar has the content itself:** pages, collections and files, in place of the apps and the Backend that hold them. Each group comes from the plugin that has it, and opens the screen that it already has.
- **Publishing stays an action of its own.** An app that publishes by itself does so after each save of someone who can publish it. The Editor role can't, so somebody else publishes what they save.

## Steps

1. **Words and images of pages,** in a form with the page beside it. It is where a project opens for people who can change what pages say, and not the pages.
2. **One place for everything a client changes:** the sidebar lists the collections and files that they can change, beside the pages.
3. **Items of collections in tools for agents,** so that a tool can add an article or change one.

## Left out for now

- Words that are in the design of a component. All its copies share them. A copy's own words and images are there.
- Adding, moving or removing parts of a page.
- Words of plugin elements.

## Tests

- **The kernel** has tests for what of a page can be changed, and that nothing else changes.
- **Integration tests:** someone who changes only words can't save a page, change what is locked or open another project. A tool adds and changes items with its other steps or not at all, and only for people who can change them.
- **One browser journey:** a client opens a project, changes a heading, sees it on the page and finds it saved.

## Status

- **Step 1 is built.**
- **Step 2 is built.** The usual Editor role has no files, until an owner lets it see them.
- **Step 3 is built.** The Collections plugin has the items of a project as steps for tools. An image is the ID of one that the project has already, as a tool can't upload images yet. The owner says in the tool which fields an agent should fill in.
