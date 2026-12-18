CREATE TABLE `collection_items` (
	`id` text PRIMARY KEY NOT NULL,
	`collection_id` text NOT NULL,
	`application_id` text NOT NULL,
	`slug` text NOT NULL,
	`position` integer NOT NULL,
	`draft` text DEFAULT '{}' NOT NULL,
	`published` text,
	`published_revision` integer,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`collection_id`,`application_id`) REFERENCES `project_collections`(`id`,`application_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "collection_item_draft_json" CHECK(json_valid("collection_items"."draft")),
	CONSTRAINT "collection_item_draft_size" CHECK(length("collection_items"."draft") <= 65536),
	CONSTRAINT "collection_item_published_json" CHECK("collection_items"."published" IS NULL OR (json_valid("collection_items"."published") AND length("collection_items"."published") <= 65536)),
	CONSTRAINT "collection_item_published_revision" CHECK(("collection_items"."published" IS NULL) = ("collection_items"."published_revision" IS NULL)),
	CONSTRAINT "collection_item_revision_positive" CHECK("collection_items"."revision" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `collection_items_slug_unique` ON `collection_items` (`collection_id`,`slug`) WHERE "collection_items"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX `collection_items_position_idx` ON `collection_items` (`collection_id`,`position`);--> statement-breakpoint
CREATE TABLE `project_collections` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`part_id` text NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`fields` text DEFAULT '[]' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`deleted_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`part_id`,`application_id`) REFERENCES `project_parts`(`id`,`application_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "project_collection_fields_json" CHECK(json_valid("project_collections"."fields")),
	CONSTRAINT "project_collection_revision_positive" CHECK("project_collections"."revision" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_collections_slug_unique` ON `project_collections` (`application_id`,`slug`) WHERE "project_collections"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `project_collections_scope_unique` ON `project_collections` (`id`,`application_id`);