CREATE TABLE `site_domains` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL REFERENCES `applications`(`id`),
	`target_id` text NOT NULL REFERENCES `part_targets`(`id`),
	`domain` text NOT NULL,
	`code` text NOT NULL,
	`status` text DEFAULT 'unproven' NOT NULL,
	`checked_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT "site_domain_status_valid" CHECK("status" IN ('unproven', 'connecting', 'live', 'failing'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_domains_target_unique` ON `site_domains` (`target_id`,`domain`);
--> statement-breakpoint
CREATE UNIQUE INDEX `site_domains_proven_unique` ON `site_domains` (`domain`) WHERE "status" <> 'unproven';
--> statement-breakpoint
CREATE INDEX `site_domains_application_idx` ON `site_domains` (`application_id`);
