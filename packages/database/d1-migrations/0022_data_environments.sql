-- Collection items belong to development data or live data. Every existing
-- item is real content, so it becomes live data. Addresses and order are kept
-- per environment. A Studio rolled back to before this change would list
-- development items with live ones, as drafts no site shows, until removed.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
CREATE TABLE `__new_collection_items` (
	`id` text PRIMARY KEY NOT NULL,
	`collection_id` text NOT NULL,
	`application_id` text NOT NULL,
	`environment` text DEFAULT 'live' NOT NULL,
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
	CONSTRAINT "collection_item_environment" CHECK("__new_collection_items"."environment" IN ('development', 'live')),
	CONSTRAINT "collection_item_draft_json" CHECK(json_valid("__new_collection_items"."draft")),
	CONSTRAINT "collection_item_draft_size" CHECK(length("__new_collection_items"."draft") <= 65536),
	CONSTRAINT "collection_item_published_json" CHECK("__new_collection_items"."published" IS NULL OR (json_valid("__new_collection_items"."published") AND length("__new_collection_items"."published") <= 65536)),
	CONSTRAINT "collection_item_published_revision" CHECK(("__new_collection_items"."published" IS NULL) = ("__new_collection_items"."published_revision" IS NULL)),
	CONSTRAINT "collection_item_revision_positive" CHECK("__new_collection_items"."revision" > 0)
);
--> statement-breakpoint
INSERT INTO `__new_collection_items`("id", "collection_id", "application_id", "environment", "slug", "position", "draft", "published", "published_revision", "revision", "deleted_at", "created_at", "updated_at") SELECT "id", "collection_id", "application_id", 'live', "slug", "position", "draft", "published", "published_revision", "revision", "deleted_at", "created_at", "updated_at" FROM `collection_items`;--> statement-breakpoint
DROP TABLE `collection_items`;--> statement-breakpoint
ALTER TABLE `__new_collection_items` RENAME TO `collection_items`;--> statement-breakpoint
CREATE UNIQUE INDEX `collection_items_slug_unique` ON `collection_items` (`collection_id`,`environment`,`slug`) WHERE "collection_items"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX `collection_items_position_idx` ON `collection_items` (`collection_id`,`environment`,`position`);