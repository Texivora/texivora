-- The files of projects, for the Files plugin. A removed one stays, so that it
-- can be recovered. `content` is the SHA-256 of what is in a file, which is
-- also where the platform keeps it.
CREATE TABLE project_files (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  name TEXT NOT NULL CONSTRAINT project_files_name_length CHECK (length(trim(name)) BETWEEN 1 AND 100),
  content_type TEXT NOT NULL,
  content TEXT NOT NULL CONSTRAINT project_files_content CHECK (length(content) = 64),
  size INTEGER NOT NULL CONSTRAINT project_files_size CHECK (size >= 0),
  is_public INTEGER NOT NULL CONSTRAINT project_files_is_public CHECK (is_public IN (0, 1)),
  changed_at INTEGER NOT NULL,
  removed_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX project_files_name_idx ON project_files (application_id, name COLLATE NOCASE) WHERE removed_at IS NULL;
--> statement-breakpoint
CREATE TABLE project_file_versions (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  file_id TEXT NOT NULL REFERENCES project_files(id),
  content TEXT NOT NULL CONSTRAINT project_file_versions_content CHECK (length(content) = 64),
  size INTEGER NOT NULL CONSTRAINT project_file_versions_size CHECK (size >= 0),
  saved_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX project_file_versions_file_idx ON project_file_versions (application_id, file_id, saved_at);
--> statement-breakpoint
-- What the sites of a project serve besides their releases. Sites know nothing
-- of the plugins behind it: one that has such files adds its own here.
CREATE VIEW site_files AS
  SELECT application_id, 'files/' || name AS path, 'files' AS plugin, content, content_type
  FROM project_files
  WHERE is_public = 1 AND removed_at IS NULL;
