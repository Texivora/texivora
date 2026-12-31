-- Whether someone has to accept what an agent does with a tool first.
ALTER TABLE project_tools ADD COLUMN waits INTEGER NOT NULL DEFAULT 0 CONSTRAINT project_tools_waits CHECK (waits IN (0, 1));
--> statement-breakpoint
-- What agents want to do with such tools, until someone accepts it. `steps`
-- tells whether the tool still does the same.
CREATE TABLE waiting_tool_calls (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  agent_id TEXT NOT NULL,
  tool_id TEXT NOT NULL,
  title TEXT NOT NULL,
  steps TEXT NOT NULL,
  input TEXT NOT NULL CONSTRAINT waiting_tool_calls_input CHECK (json_valid(input)),
  screen TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX waiting_tool_calls_project_idx ON waiting_tool_calls (application_id, created_at);
--> statement-breakpoint
CREATE INDEX waiting_tool_calls_owner_idx ON waiting_tool_calls (owner_id, created_at);
