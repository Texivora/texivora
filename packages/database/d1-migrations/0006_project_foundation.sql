ALTER TABLE applications ADD COLUMN project_type TEXT NOT NULL DEFAULT 'application' CONSTRAINT project_type_valid CHECK (project_type IN ('application', 'static-site', 'cms', 'api'));
--> statement-breakpoint
ALTER TABLE applications ADD COLUMN configuration_revision INTEGER NOT NULL DEFAULT 1 CONSTRAINT project_configuration_revision_positive CHECK (configuration_revision > 0);
