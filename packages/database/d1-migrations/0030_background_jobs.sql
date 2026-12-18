CREATE TABLE background_jobs (
  id TEXT PRIMARY KEY NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  project_id TEXT NOT NULL REFERENCES applications(id),
  part_id TEXT NOT NULL,
  collection_id TEXT NOT NULL REFERENCES project_collections(id),
  collection_revision INTEGER NOT NULL,
  prompt TEXT NOT NULL,
  total INTEGER NOT NULL CONSTRAINT background_jobs_total CHECK(total BETWEEN 1 AND 100),
  completed INTEGER NOT NULL DEFAULT 0 CONSTRAINT background_jobs_completed CHECK(completed BETWEEN 0 AND total),
  status TEXT NOT NULL DEFAULT 'queued' CONSTRAINT background_jobs_status CHECK(status IN ('queued','running','completed','failed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX background_jobs_actor ON background_jobs(actor_id, created_at);
--> statement-breakpoint
CREATE INDEX background_jobs_pending ON background_jobs(status, created_at);
