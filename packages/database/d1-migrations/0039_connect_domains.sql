ALTER TABLE `site_domains` ADD `hostname_id` text;
--> statement-breakpoint
ALTER TABLE `site_domains` ADD `proven_at` integer;
--> statement-breakpoint
ALTER TABLE `site_domains` ADD `missing_since` integer;
--> statement-breakpoint
ALTER TABLE `site_domains` ADD `next_check_at` integer;
--> statement-breakpoint
CREATE INDEX `site_domains_due_idx` ON `site_domains` (`next_check_at`);
--> statement-breakpoint
CREATE TABLE `retired_hostnames` (
	`domain` text PRIMARY KEY NOT NULL,
	`due_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER site_domain_let_go AFTER UPDATE OF status ON site_domains WHEN OLD.status <> 'unproven' AND NEW.status = 'unproven' BEGIN
  INSERT OR IGNORE INTO retired_hostnames (domain) VALUES (NEW.domain);
  UPDATE site_domains SET hostname_id = NULL, proven_at = NULL, missing_since = NULL, next_check_at = NULL WHERE id = NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER site_domain_removed AFTER DELETE ON site_domains WHEN OLD.status <> 'unproven' BEGIN
  INSERT OR IGNORE INTO retired_hostnames (domain) VALUES (OLD.domain);
END;
