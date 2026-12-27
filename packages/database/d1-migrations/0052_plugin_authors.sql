-- A plugin now says who made it apart from who made the icons in it. Texivora
-- made the plugins of open packs, and a workspace those of icons it brought.
UPDATE `workspace_plugins` SET `definition` = json_patch(`definition`, json_object('author', json_object('plugin', CASE WHEN `workspace_id` IS NULL OR `origin` IS NOT NULL THEN 'Texivora' ELSE (SELECT `name` FROM `workspaces` WHERE `id` = `workspace_plugins`.`workspace_id`) END, 'icons', json_extract(`definition`, '$.author.name'), 'name', NULL))) WHERE json_extract(`definition`, '$.author.plugin') IS NULL;--> statement-breakpoint
-- Notes says who made it too, which changes the fingerprint of its source.
UPDATE `plugin_installations` SET `artifact_digest` = 'sha256:1459e9ce9c8397ba6ed1e48e30edae2e6f5c111423510a58e19b2f8ad77fa3ee' WHERE `plugin_id` = '903b99db-b22a-4a11-8d77-c0859f1e853c' AND `artifact_digest` = 'sha256:190b8f8f81c9c99ba5f81505a553ccd004d001a7814dd63494d4748d4afc86a3';
