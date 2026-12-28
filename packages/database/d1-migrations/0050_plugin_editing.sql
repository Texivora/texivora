-- A plugin now says itself who made it, how many icons it has and what its owner
-- can change, instead of columns and code for icon packs saying so.
-- Open packs added before `author` was stored only name it in the description
-- made for them, such as "1,200 icons by Someone.". Packs that someone brought
-- before then have it in their license text, so they stay as they are.
UPDATE `workspace_plugins` SET `author` = substr(json_extract(`definition`, '$.about.description'), length(printf('%,d', `icons`)) + CASE `icons` WHEN 1 THEN 10 ELSE 11 END, length(json_extract(`definition`, '$.about.description')) - length(printf('%,d', `icons`)) - CASE `icons` WHEN 1 THEN 10 ELSE 11 END) WHERE `author` IS NULL AND `origin` IS NOT NULL AND json_extract(`definition`, '$.about.description') LIKE printf('%,d', `icons`) || CASE `icons` WHEN 1 THEN ' icon' ELSE ' icons' END || ' by _%.';--> statement-breakpoint
UPDATE `workspace_plugins` SET `definition` = json_set(`definition`, '$.icons.count', `icons`);--> statement-breakpoint
UPDATE `workspace_plugins` SET `definition` = json_set(`definition`, '$.author', json_object('name', `author`)) WHERE `author` IS NOT NULL;--> statement-breakpoint
UPDATE `workspace_plugins` SET `definition` = json_set(`definition`, '$.editable', json(CASE WHEN `origin` IS NULL THEN '["name","description","author","license"]' ELSE '["name","description"]' END)) WHERE `workspace_id` IS NOT NULL;--> statement-breakpoint
-- Descriptions that nobody wrote are made from the author and the count again.
UPDATE `workspace_plugins` SET `definition` = json_remove(`definition`, '$.about.description') WHERE json_extract(`definition`, '$.about.description') = printf('%,d', `icons`) || CASE `icons` WHEN 1 THEN ' icon' ELSE ' icons' END || COALESCE(' by ' || `author`, '') || '.';
