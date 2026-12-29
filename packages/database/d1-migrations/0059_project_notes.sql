-- Notes belong to a project, and no longer to one installation, so a project
-- keeps them when its workspace installs the plugin. The old Studio still
-- writes `installation_id` until it is replaced, and a later migration drops it.
CREATE TABLE notes_new (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  installation_id TEXT,
  title TEXT NOT NULL CONSTRAINT notes_title_length CHECK (length(trim(title)) BETWEEN 1 AND 200),
  body TEXT NOT NULL CONSTRAINT notes_body_length CHECK (length(body) <= 100000),
  revision INTEGER NOT NULL DEFAULT 1 CONSTRAINT notes_revision_positive CHECK (revision > 0),
  created_at INTEGER NOT NULL CONSTRAINT notes_created_at_nonnegative CHECK (created_at >= 0)
);
--> statement-breakpoint
INSERT INTO notes_new (id, application_id, installation_id, title, body, revision, created_at) SELECT id, application_id, installation_id, title, body, revision, created_at FROM notes;
--> statement-breakpoint
DROP TABLE notes;
--> statement-breakpoint
ALTER TABLE notes_new RENAME TO notes;
--> statement-breakpoint
CREATE INDEX notes_scope_page_idx ON notes(application_id, created_at, id);
--> statement-breakpoint
CREATE TRIGGER notes_immutable_scope BEFORE UPDATE OF id, application_id, created_at ON notes
WHEN NEW.id != OLD.id OR NEW.application_id != OLD.application_id OR NEW.created_at != OLD.created_at
BEGIN SELECT RAISE(ABORT, 'notes_immutable_scope'); END;
