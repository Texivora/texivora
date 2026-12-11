# First-party plugin catalog and integration plan

Build business functionality as registry packages, never kernel exceptions. Initial catalog: Notes (reference), Support, CMS, Forms, Pages, Contacts, Services, Locations, Scheduling, Booking, Payments, Notifications, Templates, Automations/Workflows, Documents, Reviews, Calendar, Exports, Waitlist, Collaboration, Logging and Live updates; later observability viewer, freelancer/time tracking, education and inventory. Collaboration and Logging are described in the [plugin design](plugin-design.md#collaboration-and-logging). Audit infrastructure is kernel; viewer can be plugin. Dependencies explicit; optional integrations activate only when compatible packages and grants exist.

## Support (early useful plugin)

Install contributes customer-facing support widget/form, ticket history and replies; management navigation and inbox, ticket detail, assignments, statuses, settings; workspace-level aggregated inbox restricted to authorized apps; headless actions/queries/events/API. MVP: create ticket, customer/admin replies, status, team assignment, inbox, cross-app authorized aggregation. Defaults work out of box. Settings: label, default priority, enabled features, assignment strategy, widget placement, custom categories/statuses later. Stable contribution IDs, extension points for assignment, ticket actions, validation and widget. Optional integrations: Booking appointment link, Payments payment/refund context, Contacts customer history, CMS help articles, Notifications updates, Forms custom intake, Workflows escalation, AI classification/summaries/drafts, Observability error trace links. Later live chat, email-to-ticket, SLA, knowledge base, AI agents, automated escalation. Platform's own support should use same plugin in an internal application. Avoid exposing internal notes or unrelated customer records.

## CMS and pages

Headless collections, fields, relationships, entries, drafts/publish, authorized public/private APIs; SW Mirsky books as initial model. Later visual page builder, layouts, components, data binding, preview, versioned publish. Forms uses existing multi-step library, conditional steps and validation. External app consumes scoped API; platform app uses explicit connection.

## Booking ecosystem

Contacts, Services, Locations, Scheduling provide reusable capabilities; Booking orchestrates them. Configurable participant labels/counts, service selection/dependencies, fixed/custom locations, travel pricing, capacity, time zone, cancellation/reschedule policies, booking steps and deposit rules. Payments independent: obligations, claims, ledger, refunds, waivers, adjustments, idempotency. Notifications/templates/calendar/documents/reviews/waitlist/exports optional. Example flows: Arielie participants/services/location/date/deposit/confirm; Dvora consultation/intake/time/review/submit. Illustrative, validate actual behavior before migration. Extension points for steps, pricing, validation, confirmation, appointment actions/tabs. Custom flow uses same backend actions; no client-specific kernel logic.

## Live updates

Open pages of a published site update when a new release goes live, without a reload. Installed per project; uninstalled sites behave as today. The page script listens for release changes and morphs the current page into the new release's HTML with an open-source DOM-merging library (idiomorph), keeping scroll and focus; if the page no longer exists in the new release, it reloads. A missed notice is caught up when the tab becomes visible again. Only live releases update: version addresses are fixed snapshots, and Studio's release preview stays script-free. Settings: enabled, and later holding an update while a visitor is filling in a form. Installing or removing the plugin takes effect at the next publish, because the script is part of the release.

It ships as a bundled first-party plugin, like Notes, and needs three platform pieces first, each an independently testable slice:

1. **Published page contributions.** An extension point that lets an installed plugin release add a platform-hosted script to published pages. Published sites currently send a script-free content security policy; a release with contributions allows exactly those scripts by hash and nothing else. Only reviewed plugin releases contribute code, never code entered in the editor.
2. **Release events.** Post-commit `release.live` and `site.unpublished` events that installed plugins react to. Live updates tolerates missed events, so it can ship before durable delivery guarantees exist; plugins that need guarantees wait for them.
3. **Plugin routes on the sites Worker.** A reserved path such as `/_texivora/plugins/<plugin>/*` that the sites Worker routes to the installed plugin. Live updates uses it for a WebSocket to one Durable Object per site, using the hibernation API so idle connections cost almost nothing. Separately deployed plugin Workers remain out of scope.

Forms, analytics and support widgets reuse these pieces. Live updates attaches to the Web app's `site` target once [composable projects](../plans/composable-projects.md) slice 1 moves the live release there.
