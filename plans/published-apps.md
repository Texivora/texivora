# Published apps plan

Step 7 of the [plugin-first plan](plugin-first-studio.md#order): people sign in to a site that someone built, and some of its pages and elements are only for them.

## Where things are today

- **A site is files.** Publishing writes each page to the bucket, and the Worker in `apps/sites` sends them. Pages with live items at their address are drawn when they are asked for (`visits.ts`), from what the release keeps.
- **A site knows nobody.** The Worker answers only `GET` and `HEAD`, and never sets a cookie. Its pages can have no forms, and one script, which is Texivora's own.
- **Permissions is about Studio.** A page that is hidden from a role is hidden in Studio and from its agents. Everyone can still visit it on the site.

## Goal

The owner of a site adds a client by email. The client opens the site, asks for a link, and sees a page that others can't. Someone without access gets no trace of what the page says: not in the HTML, the CSS, the images, the sitemap or a cache.

## Decisions

The [first plan](plugin-first-studio.md#published-apps) already decided that people of a site are never stored with Texivora's accounts, that the same Permissions plugin works here, and that only pages with rules lose their static file. These are proposed, and not agreed yet:

### People and signing in

- **A new plugin, Visitors, has the people of a site.** It has their list in Studio, and says who is asking. Permissions uses it for roles, and knows nothing about signing in.
- **They have a database of their own,** `texivora-visitors`. Studio and the sites Worker both use it. Each row names its site, and the same email address on two sites is two people.
- **They sign in with a link by email, and with nothing else at first.** There is no password to leak, to forget or to reset. The link works once, for 15 minutes. The write that starts a session is also the one that uses up the link, and it only counts if the link was unused until then. Two uses at the same moment therefore give one session.
- **The link opens a page with a button.** Programs that check emails open links, and would use it up.
- **Only people who were added can sign in.** Letting everyone sign up is a setting for later.
- **The answer is always the same,** whether or not someone was added, so nobody can find out who belongs to a site.
- **A session is a cookie for one address.** It has the prefix `__Host-`, so another site on `texivora.app` can neither read nor set it. The database keeps only a hash of it, and removing a person ends their sessions at once.

### Limited pages

- **A rule says who can see a page on the site:** everyone, everyone who is signed in, or some roles. It is a row in the table of rules, with an action of its own, so hiding a page in Studio and limiting it on the site stay two things.
- **A limited page is published somewhere else in the bucket.** A Worker from before this, or a mistake in finding a page, then gives Not found and never the page.
- **A new limit counts at once.** The Worker reads the current rules and those of the release, and a page is limited if either says so. Lifting a limit takes publishing again, as the file has to move.
- **If the rules can't be read, the page is closed.** The same goes for when Permissions is gone.
- **What belongs to a limited page is limited too.** Images that no open page shows are kept beside it. The page is left out of the sitemap and is sent with `private, no-store`.
- **Someone who may not see it is asked to sign in,** or is told that the page is not for them if they are signed in already. Neither says the title of the page.

### Limited elements

- **A page with limited elements is drawn when it is asked for,** from what the release keeps, as pages with live items are. What the visitor may not see is taken out before the page is drawn, so its CSS and images are gone too.
- **What an open visitor sees is still a file.** Only signed-in people wait for the page to be drawn.

### Not now

- Passwords, and signing in with other services.
- What a visitor can change, or has of their own, such as orders.
- Signing in on phone apps.

## Order

Each is one stacked pull request and leaves `main` deployable.

1. **Visitors.** The database, the plugin with its list of people in Studio, and adding and removing them.
2. **Signing in.** The pages, the emails and the sessions on the sites Worker, with limits on how often a link can be asked for.
3. **Limited pages.** The rule in the settings of a page, where publishing puts the files, and the check in the Worker.
4. **Roles on a site,** and seeing a page in Studio as one of them.
5. **Limited elements.**

**Done when** a client signs in to a published site and sees a page and an element that a visitor who is not signed in can't find anywhere.

## Tests

- **Kept apart:** a session, a link and a person of one site do nothing on another one.
- **Nothing leaks:** for each limit, the HTML, the CSS, the images, the sitemap, an address of an earlier version and the answer to `HEAD` say nothing about it.
- **Closed by default:** the page is closed if the rules can't be read, and a Worker that doesn't know limited pages can't find one.
- **Links:** one works once, not after its time, and only on the site it was asked for on. Two uses at the same moment start only one session.
- **One browser journey:** an owner limits a page and adds a client, who signs in and sees it.

## Risks

- **Emails that look like phishing.** They name the site, come from Texivora's address and hold one link. How many a site can send in a day is limited.
- **Speed.** A page without limits must not wait for any of this. The Worker asks for the limits in the query that finds the release.
- **Personal data.** A site keeps an email address, a name and when someone last signed in, and nothing else. Removing a person deletes all of it.

## What it needs first

- **Agreement on the proposals above.**
- **The database `texivora-visitors` in the Cloudflare account.** The first pull request can't be deployed without it.

## Status

Proposed on 2026-12-30. Nothing is built.
