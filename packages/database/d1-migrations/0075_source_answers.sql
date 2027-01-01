-- What plugins found out for values on pages, such as what a link says about
-- itself. Kept, so that sites don't wait for it and stay the same.
CREATE TABLE source_answers (
  application_id TEXT NOT NULL REFERENCES applications(id),
  source TEXT NOT NULL CONSTRAINT source_answers_source CHECK (json_valid(source)),
  question TEXT NOT NULL,
  -- Nothing if it was asked and nobody could say.
  answer TEXT CONSTRAINT source_answers_answer CHECK (answer IS NULL OR json_valid(answer)),
  asked_at INTEGER NOT NULL,
  used_at INTEGER NOT NULL,
  claim TEXT,
  PRIMARY KEY (application_id, source, question)
);
--> statement-breakpoint
CREATE INDEX source_answers_asked_idx ON source_answers (application_id, asked_at);
--> statement-breakpoint
-- The hash of an image that was downloaded for such an answer. The library
-- doesn't list those.
ALTER TABLE project_assets ADD COLUMN digest TEXT;
--> statement-breakpoint
CREATE INDEX project_assets_digest_idx ON project_assets (application_id, digest) WHERE digest IS NOT NULL;
