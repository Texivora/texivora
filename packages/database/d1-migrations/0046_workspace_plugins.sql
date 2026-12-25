CREATE TABLE `workspace_plugins` (
	`id` text PRIMARY KEY NOT NULL,
	`workspace_id` text NOT NULL REFERENCES `workspaces`(`id`),
	`actor_id` text NOT NULL REFERENCES `users`(`id`),
	`origin` text,
	`version` text NOT NULL,
	`definition` text NOT NULL,
	`drawings` text NOT NULL,
	`digest` text NOT NULL,
	`icons` integer NOT NULL,
	`status` text DEFAULT 'adding' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT `workspace_plugins_status` CHECK(`status` IN ('adding', 'ready')),
	CONSTRAINT `workspace_plugins_definition_json` CHECK(json_valid(`definition`)),
	CONSTRAINT `workspace_plugins_drawings_json` CHECK(json_valid(`drawings`))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_plugins_origin_unique` ON `workspace_plugins` (`workspace_id`,`origin`);
