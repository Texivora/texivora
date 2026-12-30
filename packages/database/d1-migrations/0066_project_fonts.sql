-- The fonts that people added to a project, for the Fonts plugin. A removed one
-- stays, no longer offered, because text can still use it. `faces` lists its
-- files as JSON.
CREATE TABLE project_fonts (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  name TEXT NOT NULL CONSTRAINT project_fonts_name_length CHECK (length(trim(name)) BETWEEN 1 AND 60),
  fallback TEXT NOT NULL CONSTRAINT project_fonts_fallback CHECK (fallback IN ('sans-serif', 'serif', 'monospace')),
  license TEXT NOT NULL,
  license_text TEXT NOT NULL,
  catalog_id TEXT,
  faces TEXT NOT NULL CONSTRAINT project_fonts_faces CHECK (json_valid(faces)),
  is_offered INTEGER NOT NULL CONSTRAINT project_fonts_is_offered CHECK (is_offered IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX project_fonts_name_idx ON project_fonts (application_id, name COLLATE NOCASE);
