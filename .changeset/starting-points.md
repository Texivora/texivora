---
"@texivora/kernel": minor
"@texivora/backend": minor
"@texivora/studio": minor
---

Replace project types with starting points. Creation asks for a starting point (Website, Web app with backend, Mobile app, Backend only or Blank), project types can no longer be changed, and new `part.add`, `part.archive`, `part.restore` and `part.rename` operations change a project's parts. Publishing and releases act on the Web app: the releases page moves to `/projects/$projectId/apps/$partId/releases` and release downloads to `/api/projects/$projectId/apps/$partId/releases/$releaseId/export`.
