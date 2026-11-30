# First-party plugin catalog and integration plan

Build business functionality as registry packages, never kernel exceptions. Initial catalog: Notes (reference), Support, CMS, Forms, Pages, Contacts, Services, Locations, Scheduling, Booking, Payments, Notifications, Templates, Automations/Workflows, Documents, Reviews, Calendar, Exports, Waitlist; later observability viewer, freelancer/time tracking, education and inventory. Audit infrastructure is kernel; viewer can be plugin. Dependencies explicit; optional integrations activate only when compatible packages and grants exist.

## Support (early useful plugin)

Install contributes customer-facing support widget/form, ticket history and replies; management navigation and inbox, ticket detail, assignments, statuses, settings; workspace-level aggregated inbox restricted to authorized apps; headless actions/queries/events/API. MVP: create ticket, customer/admin replies, status, team assignment, inbox, cross-app authorized aggregation. Defaults work out of box. Settings: label, default priority, enabled features, assignment strategy, widget placement, custom categories/statuses later. Stable contribution IDs, extension points for assignment, ticket actions, validation and widget. Optional integrations: Booking appointment link, Payments payment/refund context, Contacts customer history, CMS help articles, Notifications updates, Forms custom intake, Workflows escalation, AI classification/summaries/drafts, Observability error trace links. Later live chat, email-to-ticket, SLA, knowledge base, AI agents, automated escalation. Platform's own support should use same plugin in an internal application. Avoid exposing internal notes or unrelated customer records.

## CMS and pages

Headless collections, fields, relationships, entries, drafts/publish, authorized public/private APIs; SW Mirsky books as initial model. Later visual page builder, layouts, components, data binding, preview, versioned publish. Forms uses existing multi-step library, conditional steps and validation. External app consumes scoped API; platform app uses explicit connection.

## Booking ecosystem

Contacts, Services, Locations, Scheduling provide reusable capabilities; Booking orchestrates them. Configurable participant labels/counts, service selection/dependencies, fixed/custom locations, travel pricing, capacity, time zone, cancellation/reschedule policies, booking steps and deposit rules. Payments independent: obligations, claims, ledger, refunds, waivers, adjustments, idempotency. Notifications/templates/calendar/documents/reviews/waitlist/exports optional. Example flows: Arielie participants/services/location/date/deposit/confirm; Dvora consultation/intake/time/review/submit. Illustrative, validate actual behavior before migration. Extension points for steps, pricing, validation, confirmation, appointment actions/tabs. Custom flow uses same backend actions; no client-specific kernel logic.
