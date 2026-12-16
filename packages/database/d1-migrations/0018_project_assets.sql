-- Each project gets an image library. Assets are uploaded into private storage and soft-deleted.
CREATE TABLE `project_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`key` text NOT NULL,
	`name` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`actor_id` text NOT NULL,
	`deleted_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "project_asset_size_positive" CHECK("project_assets"."size" > 0),
	CONSTRAINT "project_asset_dimensions_positive" CHECK("project_assets"."width" > 0 AND "project_assets"."height" > 0)
);
--> statement-breakpoint
CREATE INDEX `project_assets_application_idx` ON `project_assets` (`application_id`,`created_at`);