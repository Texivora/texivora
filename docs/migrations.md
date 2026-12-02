# Existing client migration plan

Goal: rebuild Glammed by Arielie and Nutrition with Dvora using the platform; SW Mirsky validates headless CMS/external consumption. First register external applications and centralize management. Migrate incrementally, not big bang. Preserve data, IDs or mappings, auth, public URLs, SEO, policies, payment ledger and audit history. Inventory features, schema, integrations, tests and deployment; build mapping and dry-run import; reconcile counts/amounts; parallel test; obtain approval for cutover and rollback plan. Do not touch production without authorization.

## Prior repository review (limited)

Earlier review covered PR descriptions, changed filenames and portions of schemas/admin registry, not complete diffs or live behavior. No new repository verification for this bundle. Links for follow-up:

- [Dvora CLI PR #2](https://github.com/jfdevelops/nutrition-with-dvora/pull/2), [layout migration #3](https://github.com/jfdevelops/nutrition-with-dvora/pull/3), [schema](https://github.com/jfdevelops/nutrition-with-dvora/blob/main/convex/schema.ts).
- [Arielie CLI PR #64](https://github.com/jfdevelops/glammed-by-arielie/pull/64), [layout migration #65](https://github.com/jfdevelops/glammed-by-arielie/pull/65), [schema](https://github.com/jfdevelops/glammed-by-arielie/blob/main/convex/schema.ts).
- [SW Mirsky repository](https://github.com/jfdevelops/swmirsky.com).

PR-reported Dvora React Layout migration v1→v4.3.0, six layouts, Zod, navigation preset; 340 frontend/575 backend tests, build placeholders, TS errors 52→51, no browser/live verification. Arielie migration 0.24→3.0 with companion packages 1.0, ArkType, resource/render-state/hosted surfaces, visual editor, navigation/settings/devtools, booking/payment/rich text/PDF, deposit/reschedule deadlines; 354 frontend/573 Convex tests and build reported passing, unrelated TS errors. These are historical PR claims, not current test results.

## Shared domain inventory

Both schemas appeared substantially similar, including legacy makeup fields in Dvora (faceCount, minFacesPerBooking, maxFacesPerBooking). Replace with configurable participant model. App settings identity/timezone/policies/payments/communications/rate limits/calendar/homepage. Bookings: serialized payload, draft/guest/auth IDs, contacts, token hash/ciphertext, start/end, capacity, addresses, policy snapshot, deposits/travel fee, soft delete; statuses pending, pending_deposit, confirmed, completed, cancelled, no_show. Booking events; payment confirmation tokens, obligations, claims (cash/Zelle/Venmo/other, review), ledger (payment/manual/waiver/adjustment/refund, operation key). Locations fixed/custom address/city/travel fee; user addresses; service types selection/dependencies; services price/duration; availability dates/slots max bookings; profiles; notification consent; Google Calendar OAuth/connections/events/feeds; waitlist launch/campaigns. Shared admin modules: settings, templates, exports, purposes, waitlist, team, services, availability, logs, builder, locations, automations, payments, documents, reviews, appointments.

Reuse tested domain logic, React Layout, Multi-step Form, CLI and page editor where compatible. Map each feature to plugin contracts; avoid copying legacy schema blindly. Validate actual client workflows, payment reconciliation, timezone/capacity races, notification consent, token security and privacy. Dvora sensitive data assessment before migration. SW Mirsky: validate actual content schema, API consumer and publish workflow before import. Success: third booking app can be configured without client-specific kernel code.
