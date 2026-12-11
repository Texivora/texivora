CREATE TABLE `part_targets` (
	`id` text PRIMARY KEY NOT NULL,
	`part_id` text NOT NULL,
	`application_id` text NOT NULL,
	`platform` text NOT NULL,
	`settings` text DEFAULT '{}' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`site_slug` text,
	`live_release_id` text,
	`auto_publish` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`part_id`,`application_id`) REFERENCES `project_parts`(`id`,`application_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "part_target_platform_valid" CHECK("part_targets"."platform" IN ('site', 'pwa', 'ios', 'android', 'chrome', 'firefox')),
	CONSTRAINT "part_target_settings_json" CHECK(json_valid("part_targets"."settings")),
	CONSTRAINT "part_target_revision_positive" CHECK("part_targets"."revision" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `part_targets_platform_unique` ON `part_targets` (`part_id`,`platform`);--> statement-breakpoint
CREATE UNIQUE INDEX `part_targets_site_slug_unique` ON `part_targets` (`site_slug`) WHERE "part_targets"."site_slug" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `project_parts` (
	`id` text PRIMARY KEY NOT NULL,
	`application_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`settings` text DEFAULT '{}' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`archived_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "project_part_kind_valid" CHECK("project_parts"."kind" IN ('web', 'mobile', 'extension', 'backend', 'content')),
	CONSTRAINT "project_part_settings_json" CHECK(json_valid("project_parts"."settings")),
	CONSTRAINT "project_part_revision_positive" CHECK("project_parts"."revision" > 0)
);
--> statement-breakpoint
CREATE INDEX `project_parts_application_idx` ON `project_parts` (`application_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `project_parts_scope_unique` ON `project_parts` (`id`,`application_id`);--> statement-breakpoint
-- Existing projects get the parts their type implies. The default Web app and its site target take the project's ID, as the Home page does. CMS and API projects keep an archived Web app, so their pages stay stored but closed.
INSERT INTO `project_parts` (`id`, `application_id`, `kind`, `name`, `archived_at`) SELECT `id`, `id`, 'web', 'Web app', CASE WHEN `project_type` IN ('cms', 'api') THEN unixepoch() * 1000 END FROM `applications`;--> statement-breakpoint
INSERT INTO `project_parts` (`id`, `application_id`, `kind`, `name`) SELECT lower(hex(randomblob(16))), `id`, 'backend', 'Backend' FROM `applications` WHERE `project_type` IN ('application', 'api');--> statement-breakpoint
INSERT INTO `project_parts` (`id`, `application_id`, `kind`, `name`) SELECT lower(hex(randomblob(16))), `id`, 'content', 'Content' FROM `applications` WHERE `project_type` = 'cms';--> statement-breakpoint
INSERT INTO `part_targets` (`id`, `part_id`, `application_id`, `platform`, `site_slug`, `live_release_id`, `auto_publish`) SELECT `id`, `id`, `id`, 'site', `site_slug`, `live_release_id`, `auto_publish` FROM `applications`;--> statement-breakpoint
DROP INDEX `applications_site_slug_unique`;--> statement-breakpoint
ALTER TABLE `applications` DROP COLUMN `site_slug`;--> statement-breakpoint
ALTER TABLE `applications` DROP COLUMN `live_release_id`;--> statement-breakpoint
ALTER TABLE `applications` DROP COLUMN `auto_publish`;--> statement-breakpoint
DROP INDEX `project_pages_slug_unique`;--> statement-breakpoint
ALTER TABLE `project_pages` ADD `part_id` text REFERENCES project_parts(id);--> statement-breakpoint
UPDATE `project_pages` SET `part_id` = `application_id`;--> statement-breakpoint
CREATE UNIQUE INDEX `project_pages_slug_unique` ON `project_pages` (`part_id`,`slug`) WHERE "project_pages"."slug" IS NOT NULL AND "project_pages"."deleted_at" IS NULL;--> statement-breakpoint
DROP INDEX `project_releases_number_unique`;--> statement-breakpoint
ALTER TABLE `project_releases` ADD `target_id` text REFERENCES part_targets(id);--> statement-breakpoint
UPDATE `project_releases` SET `target_id` = `application_id`;--> statement-breakpoint
CREATE UNIQUE INDEX `project_releases_number_unique` ON `project_releases` (`target_id`,`number`);--> statement-breakpoint
-- SQLite cannot add required columns, so these keep pages on an app part and releases on a target of their own project.
CREATE TRIGGER project_page_part_required BEFORE INSERT ON project_pages WHEN NEW.part_id IS NULL OR NOT EXISTS (SELECT 1 FROM project_parts WHERE id = NEW.part_id AND application_id = NEW.application_id AND kind IN ('web', 'mobile', 'extension')) BEGIN SELECT RAISE(ABORT, 'page_part_invalid'); END;--> statement-breakpoint
DROP TRIGGER project_page_identity_immutable;--> statement-breakpoint
CREATE TRIGGER project_page_identity_immutable BEFORE UPDATE OF id, application_id, part_id ON project_pages BEGIN SELECT RAISE(ABORT, 'page_identity_immutable'); END;--> statement-breakpoint
CREATE TRIGGER project_release_target_required BEFORE INSERT ON project_releases WHEN NEW.target_id IS NULL OR NOT EXISTS (SELECT 1 FROM part_targets WHERE id = NEW.target_id AND application_id = NEW.application_id) BEGIN SELECT RAISE(ABORT, 'release_target_invalid'); END;--> statement-breakpoint
CREATE TRIGGER project_part_identity_immutable BEFORE UPDATE OF id, application_id, kind ON project_parts BEGIN SELECT RAISE(ABORT, 'part_identity_immutable'); END;--> statement-breakpoint
CREATE TRIGGER part_target_identity_immutable BEFORE UPDATE OF id, part_id, application_id, platform ON part_targets BEGIN SELECT RAISE(ABORT, 'target_identity_immutable'); END;--> statement-breakpoint
-- New projects start with the parts their type implies, a site target and a Home page in the Desktop frame.
DROP TRIGGER project_starter_page;--> statement-breakpoint
CREATE TRIGGER project_starter_page AFTER INSERT ON applications BEGIN
  INSERT INTO project_parts (id, application_id, kind, name, archived_at) VALUES (NEW.id, NEW.id, 'web', 'Web app', CASE WHEN NEW.project_type IN ('cms', 'api') THEN unixepoch() * 1000 END);
  INSERT INTO project_parts (id, application_id, kind, name) SELECT lower(hex(randomblob(16))), NEW.id, 'backend', 'Backend' WHERE NEW.project_type IN ('application', 'api');
  INSERT INTO project_parts (id, application_id, kind, name) SELECT lower(hex(randomblob(16))), NEW.id, 'content', 'Content' WHERE NEW.project_type = 'cms';
  INSERT INTO part_targets (id, part_id, application_id, platform) VALUES (NEW.id, NEW.id, NEW.id, 'site');
  INSERT INTO project_pages (id, application_id, part_id, name) VALUES (NEW.id, NEW.id, NEW.id, 'Home');
  INSERT INTO page_revisions (page_id, application_id, revision, name, document) VALUES (NEW.id, NEW.id, 1, 'Home', '{"version":4,"nodes":[{"id":"root","parentId":null,"type":"rectangle","width":{"mode":"fixed","value":1440},"height":{"mode":"hug","min":1024},"layout":{"direction":"free","gap":0,"padding":{"top":0,"right":0,"bottom":0,"left":0},"align":"start","justify":"start","wrap":false},"text":""}]}');
END;
