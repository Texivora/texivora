ALTER TABLE `workspace_plugins` ADD `author` text;
--> statement-breakpoint
ALTER TABLE `workspace_plugins` ADD `projects` text CONSTRAINT `workspace_plugins_projects_json` CHECK(json_valid(`projects`));
