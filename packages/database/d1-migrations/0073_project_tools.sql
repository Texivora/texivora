-- The tools that projects have for agents, for the MCP server plugin. `steps`
-- has what each one does as JSON, which the plugin checks.
CREATE TABLE project_tools (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  title TEXT NOT NULL CONSTRAINT project_tools_title_length CHECK (length(trim(title)) BETWEEN 1 AND 60),
  description TEXT NOT NULL,
  steps TEXT NOT NULL CONSTRAINT project_tools_steps CHECK (json_valid(steps)),
  is_on INTEGER NOT NULL CONSTRAINT project_tools_is_on CHECK (is_on IN (0, 1)),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX project_tools_project_idx ON project_tools (application_id, created_at);
