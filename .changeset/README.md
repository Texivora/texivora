# Release changesets

Run `pnpm changeset` for a product or package change. Select each affected app or package, choose its semantic version bump, and write a user-facing description. A shared package change that affects a deployed app should include that app too. Use `pnpm changeset --empty` for documentation, tests or repository tooling that does not change a project release.

Commit the generated file with the change. CI requires a new changeset on each feature PR, including an empty one for changes that do not need a release. Release PRs consume these files, update each affected project's version and generate its CHANGELOG.md automatically. The root package is orchestration only and is not released.

See [release setup and workflow](../docs/development.md#independent-project-releases).
