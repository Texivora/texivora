-- Items remember when they were last published, so Studio can tell when live
-- data last went out. Items published before this change take their last
-- change as their publish time, the latest moment they can have been
-- published. A Studio rolled back to before this change ignores the column.
ALTER TABLE `collection_items` ADD `published_at` integer;--> statement-breakpoint
UPDATE `collection_items` SET `published_at` = `updated_at` WHERE `published` IS NOT NULL;
