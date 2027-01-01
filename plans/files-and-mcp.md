# Files and MCP servers plan

Steps 11 and 12 of the [plugin-first plan](plugin-first-studio.md#order). Agreed on 2026-12-30.

## Goal

A project keeps files of any type, and people open them in Studio. The owner of a project gives an agent a few tools of their own, such as one that replaces a document and its PDF together.

## Decisions

### Files

- **Files is a plugin that knows no type.** It uploads, replaces, renames, removes and recovers a file, and keeps its older versions. People and agents use the same actions.
- **A file keeps its address when it is replaced.** What links to it keeps working.
- **A file is private until someone puts it on the site.** It is then at `/files/<name>` on each site of the project, at once and without a release.
- **What shows or edits a file comes from other plugins.** They fill the placeholder `openers` with a view and the types that it is for. Several can be for one type, and people choose between them.
- **Every type opens in the same viewer, and fast.** A UI plugin has the parts that all types share. A plugin can get ready before someone opens a file.
- **A plugin adds a button beside an open file** through the placeholder `tools`.
- **An editor saves through Files.** It gets the file and a way to save it, so everything it saves is a version. An editor for PDFs would be a plugin like any other, with nothing to change in Files.
- **An uploaded file never runs on Studio's address.** Studio only hands it out as data, to the plugin that keeps it. A site shows images, PDFs and plain text, and downloads everything else.

### MCP servers of a project

- **A project has an address of its own for agents,** with the sign-in and roles that Texivora has already.
- **A tool is a list of steps, and each step is an action of a plugin.** Each value that a step takes is set by the owner, asked from the agent, or comes from an earlier step.
- **The owner chooses what happens with the result:** it goes live at once and together, or it waits until someone accepts it.
- **A step that fails changes nothing,** and the agent hears why.
- **The agent sees those tools and nothing else.**
- **An agent gets an address to upload a file to,** as the bytes of a file don't fit in what it says.
- **The project owner chooses what each file input accepts.** Pick PDFs, images or text files under **Allowed files**, or enter filename extensions separated by commas, such as `.tex, .md`. Leave it blank to accept any type. One match is enough. PDFs are checked by their header, PNG, JPEG, WebP, GIF and AVIF images by their headers and dimensions, and text by its UTF-8 content. Extensions are checked against the filename in the upload address's `name` query parameter.

### LaTeX

- **LaTeX is a plugin that uses Files.** It makes a PDF of a `.tex` file, for a person with a button and for a tool as a step.
- **It runs in a container on Cloudflare,** as nothing that runs in a Worker can make a PDF from LaTeX.
- **It is a choice.** A tool can also take both files from the agent.

## Steps

1. **Files,** with a viewer for images and an editor for text.
2. **A viewer for PDFs.**
3. **MCP servers of a project.**
4. **LaTeX,** with its container.

An editor for PDFs comes later.

## Left out for now

- Removing a file for good. A removed file and all versions stay stored.
- Files in the static export of a site.
- Playing part of a video or a sound, which needs range requests.

## Tests

- **Files:** integration tests that another project and a role without the permission can't upload, open or change a file, and that a removed file is not on the site. One browser journey: edit a file, go back to an older version, put it on the site, remove it and recover it.
- **MCP servers:** integration tests that an agent sees only the tools of that project, that a failed step changes nothing, and that a role still counts.
- **LaTeX:** an integration test with a stand-in for the container.

## Status

- **Steps 1 and 2 are built.** The viewer for PDFs is in the plugin that shows images and text.
- **Every type opens in one viewer, made of the UI plugin Viewer.** A file and what shows it load once someone is about to open it. Of older versions, all can be seen.
- **Files and removed files appear in a grid.** Each card shows the file name, type, size and an icon from its opener. The card opens the file, and its menu offers the actions available to that person. Upload and open-file actions appear in Studio's shared project header. Preloading a viewer does not require an edit callback.
- **Step 3 is built.** A project has its tools at `/tools/<project>`. What they change is saved at once, or waits until someone accepts it. New tool and the editor actions use the shared project header.
- **Allowed files is built.** The agent sees each input's rules in the tool schema and in the response from `prepare_upload`. The server checks the rules at upload and checks that the file was uploaded for those rules when the tool runs. An agent prepares a new upload after the choice changes.
- **Step 4 is built.** The container is a Worker of its own, `apps/latex`. The plugin LaTeX has a button beside a `.tex` file, and a step for tools that gives the PDF to a later one.
