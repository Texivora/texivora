CREATE TABLE `project_releases` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`number` integer NOT NULL,
	`actor_id` text NOT NULL,
	`renderer_version` integer NOT NULL,
	`pages` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "project_release_number_positive" CHECK("project_releases"."number" > 0),
	CONSTRAINT "project_release_pages_json" CHECK(json_valid("project_releases"."pages"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_releases_number_unique` ON `project_releases` (`application_id`,`number`);--> statement-breakpoint
ALTER TABLE `applications` ADD `site_slug` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `live_release_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `applications_site_slug_unique` ON `applications` (`site_slug`) WHERE "applications"."site_slug" IS NOT NULL;--> statement-breakpoint
ALTER TABLE `project_pages` ADD `slug` text;--> statement-breakpoint
CREATE UNIQUE INDEX `project_pages_slug_unique` ON `project_pages` (`application_id`,`slug`) WHERE "project_pages"."slug" IS NOT NULL AND "project_pages"."deleted_at" IS NULL;