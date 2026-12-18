ALTER TABLE `component_revisions` ADD `autosave_started_at` integer;--> statement-breakpoint
ALTER TABLE `page_revisions` ADD `actor_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `page_revisions` ADD `autosave_started_at` integer;--> statement-breakpoint
ALTER TABLE `user_appearance` ADD `autosave` integer DEFAULT true NOT NULL;
--> statement-breakpoint
DROP TRIGGER page_revision_delete_denied;
--> statement-breakpoint
CREATE TRIGGER page_revision_delete_denied BEFORE DELETE ON page_revisions WHEN OLD.autosave_started_at IS NULL BEGIN SELECT RAISE(ABORT, 'page_revision_immutable'); END;
