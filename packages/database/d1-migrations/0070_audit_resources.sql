-- What a change was about, such as the page that someone deleted.
ALTER TABLE `audit_events` ADD `resource_id` text;
