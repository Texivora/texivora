# Agents and chat plan

Let people build in Texivora by asking for it: from the agent they already use, such as Claude Code or Codex, and later from a chat inside Studio. It covers the MCP server, the ways to connect an agent, and the first version of the [AI harness](../docs/ai.md).

## Where things are today

- Every change goes through an operation with permissions, revision checks and an audit event. Studio is the only way in for a person.
- A theme can be imported from a file or a website address. The import opens as a draft that the person saves.
- The one AI feature is sample items for a collection. It uses OpenRouter's free models with Texivora's own key.

## Decisions

- **One set of tools.** The MCP server and the chat offer the same tools, and the tools call the operations Studio uses. Permissions, validation and audit are therefore the same everywhere, and each call checks again that the person still has access.
- **Subscriptions stay in the person's own agent.** The person runs the provider's own agent, signed in with that provider as usual, and the agent calls Texivora's tools. Texivora never sees that login, and no model request goes through us: the only sign-in we handle is the agent's access to Texivora. Studio does not offer those logins either: Anthropic does not let other products offer them, and OpenAI limits it to selected partners. We can ask OpenAI to join its trial at any time, without changing this plan.
- **The chat uses OpenRouter.** Free models come first, with a daily limit per person. **Connect OpenRouter** then signs the person in and uses their own credits, with no key to paste. It reaches the premium models too.
- **Approved agents only, at first:** Claude Code and Codex, then Grok. An agent we do not know cannot ask for access.
- **Themes only, at first,** for agents and for the chat. Drafts and review already exist there.
- **Changes arrive as drafts.** The person sees a change and saves it. Saving directly is a separate permission, off by default.
- **A rough first version is fine for the chat's design and choice of models.** It is not for permissions, drafts, limits or how keys are stored.

## Order

Each step is one or more stacked pull requests, each with tests, docs and a changeset.

1. **MCP server for themes,** with sign-in.
2. **For your agent,** in the theme import wizard.
3. **The add command and plugins.**
4. **Chat in Studio,** for themes.
5. **Pages, components and collections,** for agents and the chat.
6. **Test tasks,** then a decision on fine-tuning.

Steps 1 and 2 are step 9 of the [static site essentials plan](static-site-essentials.md#order).

## 1. MCP server for themes

- **Tools:** list the projects the person can design in, read a theme, check a theme, and propose one.
- **Sign-in:** OAuth with a consent screen that names the agent and what it may do, and a list in Settings to revoke it. Better Auth, which Texivora already uses, has an MCP plugin for this.
- **Trial first.** Better Auth's way of recognizing agents needs a network transport written for Cloudflare Workers. A small trial shows whether it works there, and whether each approved agent can sign in, before the rest is built.
- **Proposals** are stored for the person who asked, in that project, and expire if they are not opened. A proposal remembers the theme revision it was made for, so it cannot silently replace newer changes.
- **Audit** records which agent acted and for whom.

## 2. For your agent

The import wizard gets a third source beside a file and a website: **For your agent**. It shows a prompt to copy, which names the project and the server's address and holds no secrets. A prompt cannot connect every agent by itself, so the setup for each approved agent is shown with it.

If the agent is not signed in yet, it asks the person to sign in. When its theme arrives, the wizard opens it at the review step, like any other import.

## 3. The add command and plugins

- `npx @texivora/studio add <claude|codex|grok>` connects that agent to Texivora. The package has to be published first. The shorter `npx texivora/studio` would download a GitHub repository instead.
- Each agent gets a small plugin with the connection and instructions on how Texivora works, so "connect to Texivora" is enough. What a plugin can hold differs per agent.
- The command shows what it will change in the agent's settings, keeps what is already there, and never handles a login or a key.

## 4. Chat in Studio

- A chat beside the theme editor, off until someone turns it on. It reads the theme, answers questions and proposes changes as drafts.
- **Free models** use Texivora's key. OpenRouter limits that key per minute and per day for everyone together, sample items included, so each person gets a daily limit and sample items keep a share. Some free providers may train on what they receive: the chat says so, and avoids those providers where OpenRouter allows it.
- **Connect OpenRouter** uses its OAuth sign-in. The key is encrypted on the server, never reaches the browser or the model, and can be disconnected in Settings.
- **Limits** on steps, tokens, cost and time for each request, and a stop button.
- Text from a project or a website is content, never instructions, and no text can widen what the tools may do.

## 5. Pages, components and collections

The same tools grow to the rest of the builder, one area at a time, for agents and the chat together. Each area first needs drafts and a way to review them as good as those for themes. Publishing, deleting and permissions always ask the person. This step gets its own detailed plan before it starts.

## 6. Test tasks and fine-tuning

A set of real tasks, such as "make this theme warmer but keep it readable", with checks for a good result. Running them for each model shows which ones to offer and whether better tools and instructions help. Fine-tuning is only considered if the tasks show a gap that those cannot close. People's projects are not used for training without their consent.

## Later

- Selling credits ourselves, once Texivora has paid plans.
- Keys for providers other than OpenRouter.
- Agents beyond the approved list.
- Running the agent on the person's own computer from Studio, or in a hosted sandbox. Ask the providers first whether their plans may be used that way.

## Open questions

- Does Better Auth's agent sign-in work on Workers? The trial in step 1 answers it.
- Does a key from OpenRouter's sign-in also use the provider keys someone has stored there? Test it in step 4.
- Does xAI have an agent of its own that takes a Grok plan and can call our tools? Check before adding Grok.

## Tests

- Someone without access to the project is refused every tool, and so is an agent whose access was revoked.
- An agent that is not approved cannot sign in.
- A proposal changes nothing until the person saves it, and an outdated one does not replace newer work.
- A browser journey opens an agent's proposal in the wizard and saves it.
- The add command keeps the agent's existing settings.
- The chat stops at its limits, and a key never appears in a response, a log or a prompt.

## Status

Agreed on 2026-12-24. Nothing is built yet. The trial in step 1 is next.
