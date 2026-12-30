CREATE INDEX `audit_application_idx` ON `audit_events` (`application_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `page_revisions_application_idx` ON `page_revisions` (`application_id`,`created_at`);
