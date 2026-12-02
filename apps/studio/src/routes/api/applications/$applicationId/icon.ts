import { env } from 'cloudflare:workers';
import { createFileRoute } from '@tanstack/react-router';
import { applicationIcon } from '../../../../server/application-icon';
import { requireActor } from '../../../../server/context';
import { fetchFavicon } from '../../../../server/favicon';
import {
  imageContentType,
  readImage,
} from '../../../../server/image-validation';
import { createManagement } from '../../../../server/management';
import { withHttpContext } from '../../../../server/request';

export const Route = createFileRoute('/api/applications/$applicationId/icon')({
  server: {
    handlers: {
      GET: handleIcon,
      POST: handleIcon,
      PUT: handleIcon,
      DELETE: handleIcon,
    },
  },
});

const operations = {
  GET: 'application_icon.read',
  POST: 'application_icon.refresh',
  PUT: 'application_icon.upload',
  DELETE: 'application_icon.remove',
} as const;

async function handleIcon({
  request,
  params,
}: {
  request: Request;
  params: { applicationId: string };
}) {
  const method = request.method as keyof typeof operations;

  return withHttpContext(operations[method], async (context) => {
    let uploadedKey: string | undefined;
    let isCommitted = false;

    async function removeObject(key: string) {
      try {
        await env.WORKSPACE_IMAGES.delete(key);
      } catch {
        context.logger.diagnostic('application_icon.cleanup_failed');
      }
    }

    async function store(
      image: { bytes: Uint8Array; contentType: string },
      applicationId: string,
    ) {
      uploadedKey = `applications/${applicationId}/${crypto.randomUUID()}`;
      await env.WORKSPACE_IMAGES.put(uploadedKey, image.bytes, {
        httpMetadata: { contentType: image.contentType },
      });

      return uploadedKey;
    }

    if (
      method !== 'GET' &&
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
    const application = await management.requireApplication(
      params.applicationId,
      method === 'GET' ? 'read' : 'manage',
    );

    if (method === 'GET') {
      const source = new URL(request.url).searchParams.get('source');
      const key = applicationIcon(application).keyFor(source);
      const object = key ? await env.WORKSPACE_IMAGES.get(key) : null;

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
          // Site icons can be SVG; opened directly, they must not run anything.
          'content-security-policy':
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        },
      });
    }

    try {
      if (method === 'POST') {
        const icon = application.externalUrl
          ? await fetchFavicon(application.externalUrl)
          : null;
        const isSameSite = application.faviconUrl === application.externalUrl;

        // A site that is briefly unreachable keeps the icon it already has.
        if (!icon && (isSameSite || !application.faviconKey)) {
          return Response.json({ found: false });
        }

        const previousKey = await management.setApplicationFavicon(
          application,
          icon ? await store(icon, application.id) : null,
        );
        isCommitted = true;

        if (previousKey) {
          await removeObject(previousKey);
        }

        return Response.json({ found: Boolean(icon) });
      }

      let image: { bytes: Uint8Array; contentType: string } | null = null;

      if (method === 'PUT') {
        const bytes = await readImage(request);
        const contentType = imageContentType(bytes, 'upload');

        if (!contentType) {
          return Response.json(
            { message: 'Choose a PNG, JPEG or WebP image up to 1 MB.' },
            { status: 400 },
          );
        }

        image = { bytes, contentType };
      }

      const previousKey = await management.setApplicationUpload(
        application,
        image ? await store(image, application.id) : null,
      );
      isCommitted = true;

      if (previousKey) {
        await removeObject(previousKey);
      }

      return Response.json({ saved: true });
    } catch (error) {
      if (uploadedKey && !isCommitted) {
        await removeObject(uploadedKey);
      }

      throw error;
    }
  });
}
