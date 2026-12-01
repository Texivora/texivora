import { env } from 'cloudflare:workers';
import { createFileRoute } from '@tanstack/react-router';
import { requireActor } from '../../../../server/context';
import {
  readWorkspaceImage,
  workspaceImageContentType,
} from '../../../../server/image-validation';
import { createManagement } from '../../../../server/management';
import { withHttpContext } from '../../../../server/request';

export const Route = createFileRoute('/api/workspaces/$workspaceId/image')({
  server: {
    handlers: { GET: handleImage, PUT: handleImage, DELETE: handleImage },
  },
});

async function handleImage({
  request,
  params,
}: {
  request: Request;
  params: { workspaceId: string };
}) {
  return withHttpContext(
    request.method === 'GET'
      ? 'workspace_image.read'
      : request.method === 'PUT'
        ? 'workspace_image.upload'
        : 'workspace_image.remove',
    async (context) => {
      let uploadedKey: string | undefined;
      let committed = false;

      async function removeObject(key: string) {
        try {
          await env.WORKSPACE_IMAGES.delete(key);
        } catch {
          context.logger.diagnostic('workspace_image.cleanup_failed');
        }
      }

      try {
        if (
          request.method !== 'GET' &&
          request.headers.get('origin') !== new URL(context.baseUrl).origin
        ) {
          return Response.json(
            { message: 'Request origin is not allowed.' },
            { status: 403 },
          );
        }

        const actor = await requireActor(context, request.headers);
        const management = createManagement(
          context.db,
          actor.id,
          context.executionId,
        );
        const workspace = await management.requireWorkspaceOwner(
          params.workspaceId,
        );

        if (request.method === 'GET') {
          const object = workspace.imageKey
            ? await env.WORKSPACE_IMAGES.get(workspace.imageKey)
            : null;

          if (!object) {
            return new Response(null, {
              status: 404,
              headers: { 'cache-control': 'private, no-store' },
            });
          }

          return new Response(object.body, {
            headers: {
              'content-type':
                object.httpMetadata?.contentType ?? 'application/octet-stream',
              'cache-control': 'private, no-store',
              'x-content-type-options': 'nosniff',
            },
          });
        }

        if (request.method === 'PUT') {
          const bytes = await readWorkspaceImage(request);
          const contentType = workspaceImageContentType(bytes);

          if (!contentType) {
            return Response.json(
              { message: 'Choose a PNG, JPEG or WebP image up to 1 MB.' },
              { status: 400 },
            );
          }

          uploadedKey = `workspaces/${workspace.id}/${crypto.randomUUID()}`;
          await env.WORKSPACE_IMAGES.put(uploadedKey, bytes, {
            httpMetadata: { contentType },
          });
        }

        const previousKey = await management.setWorkspaceImage(
          workspace.id,
          uploadedKey ?? null,
        );
        committed = true;

        if (previousKey) {
          await removeObject(previousKey);
        }

        return Response.json({ saved: true });
      } catch (error) {
        if (uploadedKey && !committed) {
          await removeObject(uploadedKey);
        }

        throw error;
      }
    },
  );
}
