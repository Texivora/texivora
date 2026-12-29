-- A plugin that is installed once for every project of a workspace, also those
-- that are made later. A Studio from before this only knows the installations
-- of projects, which stay as they are.
CREATE TABLE `workspace_installations` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL,
	`plugin_id` text NOT NULL,
	`release_version` text NOT NULL,
	`artifact_digest` text NOT NULL,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_installations_plugin_idx` ON `workspace_installations` (`workspace_id`, `plugin_id`);--> statement-breakpoint
CREATE VIEW `project_plugins` AS SELECT p.`id`, p.`application_id`, p.`plugin_id`, p.`release_version`, p.`artifact_digest`, 0 AS `for_workspace` FROM `plugin_installations` p JOIN `applications` a ON a.`id` = p.`application_id` WHERE NOT EXISTS (SELECT 1 FROM `workspace_installations` w WHERE w.`workspace_id` = a.`workspace_id` AND w.`plugin_id` = p.`plugin_id`) UNION ALL SELECT w.`id`, a.`id`, w.`plugin_id`, w.`release_version`, w.`artifact_digest`, 1 FROM `workspace_installations` w JOIN `applications` a ON a.`workspace_id` = w.`workspace_id`;
