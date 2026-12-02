ALTER TABLE `applications` ADD `icon_source` text DEFAULT 'favicon' NOT NULL;--> statement-breakpoint
ALTER TABLE `applications` ADD `icon_key` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `favicon_key` text;--> statement-breakpoint
ALTER TABLE `applications` ADD `favicon_url` text;