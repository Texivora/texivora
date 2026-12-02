# Registry, marketplace and package management

Build the private registry/store early, not after business plugins. SDK authors packages; registry stores releases; marketplace discovers and manages them; package manager resolves and installs; runtime executes. First-party plugins use the same process.

## Package metadata

```json
{
  "name": "@brand/support",
  "version": "1.0.0",
  "sdk": "^0.1.0",
  "dependencies": { "@brand/contacts": "^1.0.0" },
  "entrypoints": { "server": "./dist/server.js", "client": "./dist/client.js" }
}
```

Illustrative manifest; contacts is optional for Support unless a specific integration requires it. Packaging generates metadata, changelog, artifact digest, runtime format, permissions, compatibility and provenance. Releases immutable; distribution tags latest/beta/canary/legacy mutable pointers. Separate platform, SDK, package and installed release versions. Namespaces belong to publishers/workspaces, e.g. @brand/cms, @jfdevelops/custom-pricing. Private by default, explicit sharing, public later.

## Resolution and lifecycle

Application declares desired ranges; package manager resolves exact transitive releases and persists lock graph with artifact digests. Initially prefer one version per package per installation scope; conflict policy, optional/peer dependencies and workspace inheritance require design. Reject cycles or incompatible versions explicitly. Never silently execute latest. Different applications may pin different compatible releases. Installation plans preview dependencies, permissions, config defaults, migrations and extension compatibility. Approve, execute idempotently, record history, activate only after successful provisioning. Disable/uninstall must consider dependents and data retention; no implicit destructive deletion. Upgrade is a changeset; config rollback is not guaranteed database rollback. Support release deprecation/revocation and emergency security policy.

## Store experience

Search, category, installed/private/updates filters; listing with description, docs, screenshots, publisher, permissions, dependencies, compatibility, versions and changelog. Select scope, optional plugin-defined setup wizard, review and install. Installed plugin tabs: overview, settings, customize, extensions, versions, logs. Universal controls: enable/disable, release channel, update policy, scope, grants, dependencies, quotas, logs. Plugin-specific settings dynamically rendered. Later: ratings, reviews, paid plugins, revenue sharing, publisher verification and security certification.

## Storage and publishing

PostgreSQL: publishers, packages, package_versions, artifacts, dependencies, distribution_tags, release_notes, access_grants, publishing_credentials; installations, configuration revisions, dependency_resolutions, installation_grants/history, migration_history, upgrade_plans. R2 immutable artifacts, Worker registry API, Queues validation and Workflows orchestration as needed. GitHub Actions + Changesets candidate for release automation. Proposed CLI: `jf plugin init/dev/test/validate/build/publish --tag beta`; `search/install/outdated/update/uninstall`. Commands are not implemented; independent brand CLI may replace jf prefix.

## Critical execution decision

Uploading JavaScript to R2 does not make it executable in a conventional bundled Worker. Common manifest supports declarative interpreter, trusted bundled code, isolated executable code and authenticated remote plugin. For early MVP, publish first-party metadata/artifacts independently and activate only releases whose executable code is available in the deployed runtime. Registry must report runtime availability honestly. To ship independent executable updates without platform redeploy, validate an isolated runtime (Cloudflare Workers for Platforms or other candidate) earlier. Never eval arbitrary packages in trusted runtime. This is an unresolved architectural spike, not a solved deployment model.
