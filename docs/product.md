# Product vision

## Agreed direction

One place to manage personal and client applications. A workspace (e.g. jfdevelops) creates an application per client; each client can access that application as its own collaborative workspace-like experience without gaining access to sibling applications. Ownership, membership, visibility and permissions are separate. Applications may be headless, externally hosted, platform-rendered, embedded, or eventually branded native apps. A single application may use several of these surfaces simultaneously.

The platform is an ecosystem, not a booking tool or CMS. First-party and customer-created plugins provide functionality. A marketplace distributes releases; users configure and compose installed functionality, extend supported behavior and build private or shared plugins. AI is an opt-in interface with broad authorized control, not a required dependency. Users can supply their own API keys; managed OpenRouter is the proposed default provider route.

## Initial customers and use cases

- jfdevelops: centralized portfolio of client applications, access management, support, operations and observability.
- Glammed by Arielie: customizable service booking, deposits, appointments, admin and customer-facing experience.
- Nutrition with Dvora: consultation scheduling, intake, service management and customer-facing site; sensitive data requires separate assessment.
- SW Mirsky: headless CMS with content API consumed by an external site or another platform application.
- Future: freelancer operations, teacher workspace, service-business workflows, API observability, inventory and arbitrary composable business apps.

## Vocabulary

Workspace: organizational boundary and collaboration scope. Application: independently configured product/data boundary and deployment-independent identity. Surface: workspace management, application management, customer UI or headless API/background execution. Plugin package: published identity; release: immutable version; installation: scoped selection and configuration; resolved instance: effective capabilities and contributions. Connection: explicitly authorized app-to-app or external consumer relationship. Capability: typed query/action/event contract. Changeset: proposed versioned configuration mutation, distinct from npm release changesets.

## Branding

Independent product identity and GitHub organization preferred; jfdevelops can retain ownership and be the first customer. Do not assume a separate legal entity is required. Management Platform is temporary. Screen invented names for existing products, trademark conflicts, domain, GitHub and npm availability before commitment; no name is cleared here. Avoid names limited to AI, booking or CMS.
