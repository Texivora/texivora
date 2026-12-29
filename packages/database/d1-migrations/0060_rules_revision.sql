-- Goes up with every change of a plugin that decides what people can do, so a
-- write can tell that the rules are still those that it was checked against.
ALTER TABLE workspaces ADD COLUMN rules_revision INTEGER NOT NULL DEFAULT 0;
