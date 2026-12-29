-- The roles that a workspace made itself, for the Permissions plugin. What each
-- one can do is the exceptions to what it starts with, as a JSON list of names.
CREATE TABLE roles (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL CONSTRAINT roles_name_length CHECK (length(trim(name)) BETWEEN 1 AND 60),
  starts_with TEXT NOT NULL CONSTRAINT roles_starts_with CHECK (starts_with IN ('everything', 'nothing')),
  except_actions TEXT NOT NULL CONSTRAINT roles_except_actions CHECK (json_valid(except_actions))
);
--> statement-breakpoint
CREATE UNIQUE INDEX roles_name_idx ON roles (workspace_id, name COLLATE NOCASE);
--> statement-breakpoint
-- Which role someone has, when it is not one that came with Texivora. The
-- platform doesn't know what it means, so it is no reference to a plugin's
-- table. `role` is `viewer` with one, for a Studio from before this.
ALTER TABLE application_grants ADD COLUMN role_id TEXT;
--> statement-breakpoint
ALTER TABLE invitations ADD COLUMN role_id TEXT;
