CREATE TABLE plugin_installations (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  plugin_id TEXT NOT NULL,
  release_version TEXT NOT NULL,
  artifact_digest TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CONSTRAINT installation_enabled_boolean CHECK (enabled IN (0, 1)),
  allow_read INTEGER NOT NULL DEFAULT 0 CONSTRAINT installation_read_boolean CHECK (allow_read IN (0, 1)),
  allow_write INTEGER NOT NULL DEFAULT 0 CONSTRAINT installation_write_boolean CHECK (allow_write IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CONSTRAINT installation_revision_positive CHECK (revision > 0),
  UNIQUE (application_id, id)
);
--> statement-breakpoint
CREATE TABLE notes (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL,
  installation_id TEXT NOT NULL,
  title TEXT NOT NULL CONSTRAINT notes_title_length CHECK (length(trim(title)) BETWEEN 1 AND 200),
  body TEXT NOT NULL CONSTRAINT notes_body_length CHECK (length(body) <= 100000),
  revision INTEGER NOT NULL DEFAULT 1 CONSTRAINT notes_revision_positive CHECK (revision > 0),
  created_at INTEGER NOT NULL CONSTRAINT notes_created_at_nonnegative CHECK (created_at >= 0),
  FOREIGN KEY (application_id, installation_id) REFERENCES plugin_installations(application_id, id)
);
--> statement-breakpoint
CREATE INDEX notes_scope_page_idx ON notes(application_id, installation_id, created_at, id);
--> statement-breakpoint
CREATE TRIGGER notes_immutable_scope BEFORE UPDATE OF id, application_id, installation_id, created_at ON notes
WHEN NEW.id != OLD.id OR NEW.application_id != OLD.application_id OR NEW.installation_id != OLD.installation_id OR NEW.created_at != OLD.created_at
BEGIN SELECT RAISE(ABORT, 'notes_immutable_scope'); END;
--> statement-breakpoint
CREATE TRIGGER installation_immutable_identity BEFORE UPDATE OF id, application_id, plugin_id ON plugin_installations
WHEN NEW.id != OLD.id OR NEW.application_id != OLD.application_id OR NEW.plugin_id != OLD.plugin_id
BEGIN SELECT RAISE(ABORT, 'installation_immutable_identity'); END;
