CREATE TABLE `plugin_installs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL REFERENCES `users`(`id`),
	`project_id` text NOT NULL REFERENCES `applications`(`id`),
	`plugin_id` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`completed` integer DEFAULT 0 NOT NULL,
	`dismissed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "plugin_installs_status" CHECK("status" IN ('running', 'completed', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plugin_installs_plugin_unique` ON `plugin_installs` (`project_id`,`plugin_id`);
--> statement-breakpoint
CREATE INDEX `plugin_installs_actor` ON `plugin_installs` (`actor_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `plugin_installs_pending` ON `plugin_installs` (`status`,`updated_at`);
