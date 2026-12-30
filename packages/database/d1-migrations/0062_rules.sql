-- What people can't do to one thing in a project, for the Permissions plugin:
-- an element that is locked, or a page that a role can't see. `target` and
-- `parts` are JSON lists of names. Without a role, a rule is about everyone but
-- the workspace's owner.
CREATE TABLE rules (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  role TEXT,
  action TEXT NOT NULL,
  target TEXT NOT NULL CONSTRAINT rules_target CHECK (json_array_length(target) > 0),
  parts TEXT NOT NULL CONSTRAINT rules_parts CHECK (json_valid(parts)),
  FOREIGN KEY (project_id, workspace_id) REFERENCES applications(id, workspace_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX rules_target_idx ON rules (project_id, target, action, coalesce(role, ''));
