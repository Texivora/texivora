-- Packs that Studio added after migration 0050 ran, but before the version that
-- came with it was live, still have to say who made them and what can change.
UPDATE `workspace_plugins` SET `definition` = json_set(`definition`, '$.icons.count', `icons`, '$.author', json_object('name', `author`), '$.editable', json(CASE WHEN `origin` IS NULL THEN '["name","description","author","license"]' ELSE '["name","description"]' END)) WHERE `workspace_id` IS NOT NULL AND `author` IS NOT NULL AND json_extract(`definition`, '$.editable') IS NULL;--> statement-breakpoint
UPDATE `workspace_plugins` SET `definition` = json_remove(`definition`, '$.about.description') WHERE json_extract(`definition`, '$.about.description') = printf('%,d', `icons`) || CASE `icons` WHEN 1 THEN ' icon' ELSE ' icons' END || ' by ' || json_extract(`definition`, '$.author.name') || '.';--> statement-breakpoint
-- Nothing uses these any more.
ALTER TABLE `workspace_plugins` DROP COLUMN `author`;--> statement-breakpoint
DROP TABLE IF EXISTS `plugin_installs`;
