# Product vision

## Agreed direction

Texivora is an app and service builder. A workspace contains projects; an application is one type of project, alongside static sites, standalone CMSs and API/backends. An application combines a visual frontend with backend functionality. A CMS manages content that other sites can consume. An API/backend hosts data and exposes explicitly configured endpoints and workflows. External site connections remain a separate compatibility flow.

Projects can evolve between types without changing identity or deleting data. Moving to a type with fewer features disables unsupported functionality while retaining configuration, content, installations and grants. Returning to a supporting type still requires current authorization and compatibility checks. A type change is a versioned, audited configuration mutation, not a data migration.

Studio presents workspace projects in its rail. With no project selected, the rail expands into workspace navigation. Selecting a project opens a compact, type-specific working environment rather than a generic management dashboard. Application building comes first: Application and Static site projects have an owner-only draft canvas; plugin elements, publishing, CMS CRUD and visual endpoint/query editors remain subsequent slices. Plugin discovery and installation belong inside the working environment and ultimately the builder, rather than a hierarchy of management pages.

Project creation is a multistep dialog using the shared Multi-step Form library. The first screen offers types, the second selects a workspace from cards showing its logo and project count or creates one in an inline card, and the last collects project details. The details header reads “Create a” followed by a type dropdown and a workspace dropdown. Choosing New workspace in that dropdown replaces it with an inline name input and create/cancel actions, keeping the details form visible. Selecting a workspace card advances directly to details; choosing or creating a workspace keeps the background page in place. A newly created workspace persists even if project creation is cancelled. Switching types preserves shared answers; future type-specific answers need separate retained drafts and validation. Only the last screen offers Create. The initial profiles share the same name and description fields. The library owns field state and completion; Studio owns URL-based navigation.

The platform is an ecosystem, not a booking tool or CMS. First-party and customer-created plugins provide functionality. A marketplace distributes releases; users configure and compose installed functionality, extend supported behavior and build private or shared plugins. AI is an opt-in interface with broad authorized control, not a required dependency. Users can supply their own API keys; managed OpenRouter is the proposed default provider route.

## Initial customers and use cases

- jfdevelops: centralized portfolio of client applications, access management, support, operations and observability.
- Glammed by Arielie: customizable service booking, deposits, appointments, admin and customer-facing experience.
- Nutrition with Dvora: consultation scheduling, intake, service management and customer-facing site; sensitive data requires separate assessment.
- SW Mirsky: headless CMS with content API consumed by an external site or another platform application.
- Future: freelancer operations, teacher workspace, service-business workflows, API observability, inventory and arbitrary composable business apps.

## Vocabulary

Workspace: organizational boundary and collaboration scope. Project: independently configured product/data boundary and deployment-independent identity. Application: a project profile that combines frontend and backend functionality. Surface: workspace management, application management, customer UI or headless API/background execution. Plugin package: published identity; release: immutable version; installation: scoped selection and configuration; resolved instance: effective capabilities and contributions. Connection: explicitly authorized app-to-app or external consumer relationship. Capability: typed query/action/event contract. Changeset: proposed versioned configuration mutation, distinct from npm release changesets.

## Branding

Texivora is the selected product identity and GitHub organization; jfdevelops can retain ownership and be the first customer. Do not assume a separate legal entity is required. Name selection does not establish trademark, domain or npm availability; no legal clearance is claimed here. Avoid names limited to AI, booking or CMS.
