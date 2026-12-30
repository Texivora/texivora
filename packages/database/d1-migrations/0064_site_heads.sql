-- What someone chose for how a site shows in browsers, search engines and
-- shared links, for the SEO plugin. Empty text leaves it as the project has it.
CREATE TABLE seo_sites (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL,
  app_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT,
  image TEXT,
  is_listed INTEGER NOT NULL CONSTRAINT seo_sites_is_listed CHECK (is_listed IN (0, 1)),
  FOREIGN KEY (app_id, application_id) REFERENCES project_parts(id, application_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX seo_sites_app_idx ON seo_sites (app_id);
--> statement-breakpoint
-- What plugins said about a site when it was published, as JSON, to tell when
-- they would say something else.
ALTER TABLE project_releases ADD head TEXT;
