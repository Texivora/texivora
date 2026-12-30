-- Goes up with every change of a plugin that decides what people can do, so a
-- write can tell that the rules are still those that it was checked against.
ALTER TABLE workspaces ADD COLUMN rules_revision INTEGER NOT NULL DEFAULT 0;--> statement-breakpoint
-- Whether the plugin decided when it was installed. If a later deploy lacks its
-- server code, the backend still knows that something should have been asked.
ALTER TABLE workspace_installations ADD COLUMN decides INTEGER NOT NULL DEFAULT 0;
