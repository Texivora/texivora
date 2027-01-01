import {
  DraftImageError,
  PayloadTooLargeError,
  PlatformError,
} from '@texivora/kernel';
import { Cause, Effect, Exit } from 'effect';
import type { ConnectedAgent } from '../auth/agent-auth';
import { Auth } from '../auth/auth';
import { Config } from '../config/config';
import { type ConfigurationError, StorageError } from '../errors';
import { applicationIcon } from '../media/application-icon';
import { fetchFavicon } from '../media/favicon';
import {
  assetName,
  describeImage,
  imageContentType,
  readAsset,
  readImage,
  readUploaded,
} from '../media/image-validation';
import { Actor } from '../services/actor';
import { AgentTools } from '../services/agent-tools';
import { Applications } from '../services/applications';
import { Assets } from '../services/assets';
import { DraftImages } from '../services/draft-images';
import { Execution } from '../services/execution';
import { Fonts } from '../services/fonts';
import {
  maximumPluginFileBytes,
  PluginServers,
} from '../services/plugin-servers';
import { Sites } from '../services/sites';
import { StoredImages } from '../services/stored-images';
import { Workspaces } from '../services/workspaces';
import type { OperationCalls } from './operations/calls';
import type { BackendServices } from './services';

function authUnavailable() {
  return Response.json(
    { message: 'Authentication is temporarily unavailable.' },
    { status: 503, headers: { 'cache-control': 'private, no-store' } },
  );
}

export const handleAuth = Effect.fnUntraced(function* (request: Request) {
  const auth = yield* Auth;
  const response = yield* auth.handle(request);

  if (!response) {
    return authUnavailable();
  }

  const headers = new Headers(response.headers);
  headers.set('cache-control', 'private, no-store');

  if (response.status === 429) {
    const retryAfter = headers.get('x-retry-after');

    if (retryAfter && /^\d+$/.test(retryAfter)) {
      headers.set('retry-after', retryAfter);
    }
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});

/**
 * An agent's call to a tool, answered with `operationsFor` its person. With a
 * project, it is about the tools which that has.
 */
export const handleAgent = Effect.fnUntraced(function* (
  request: Request,
  projectId: string | undefined,
  operationsFor: (agent: ConnectedAgent, executionId: string) => OperationCalls,
) {
  if (projectId !== undefined && !uuid.test(projectId)) {
    return notFound();
  }

  const { BETTER_AUTH_URL } = yield* Config;
  const { id } = yield* Execution;
  const origin = request.headers.get('origin');

  // Agents are programs of their own. A page on another site has no business
  // here, even with a token.
  if (origin && origin !== new URL(BETTER_AUTH_URL).origin) {
    return Response.json(
      { message: 'Request origin is not allowed.' },
      { status: 403 },
    );
  }

  const auth = yield* Auth;
  const applications = yield* Applications;
  const response = yield* auth.handleAgent(
    request,
    projectId === undefined ? 'texivora' : 'projects',
    async (verified, agent) => {
      const operations = operationsFor(agent, id);

      if (projectId !== undefined) {
        const found = await Effect.runPromiseExit(
          applications
            .requireApplication(projectId, 'workspace.viewProject')
            .pipe(Effect.provideService(Actor, agent.user)),
        );

        if (Exit.isFailure(found)) {
          const error = Cause.squash(found.cause);

          if (!(error instanceof PlatformError)) {
            throw error;
          }

          return Response.json(
            { message: error.message },
            { status: error.status },
          );
        }

        const { answerProjectAgent } = await import('../agents/project-tools');

        return answerProjectAgent(verified, operations, projectId);
      }

      const { answerAgent } = await import('../agents/tools');

      return answerAgent(verified, operations, agent.permissions);
    },
  );

  if (!response) {
    return authUnavailable();
  }

  const headers = new Headers(response.headers);
  headers.set('cache-control', 'private, no-store');

  return new Response(response.body, { status: response.status, headers });
});

export const rejectForeignOrigin = Effect.fnUntraced(function* (
  request: Request,
) {
  const config = yield* Config;

  if (
    request.method === 'GET' ||
    request.headers.get('origin') === new URL(config.BETTER_AUTH_URL).origin
  ) {
    return null;
  }

  return Response.json(
    { message: 'Request origin is not allowed.' },
    { status: 403 },
  );
});

const readUpload = Effect.fnUntraced(function* (request: Request) {
  const bytes = yield* Effect.tryPromise({
    try: () => readImage(request),
    catch: (cause) =>
      cause instanceof PayloadTooLargeError
        ? cause
        : new StorageError(undefined, { cause }),
  });
  const contentType = imageContentType(bytes, 'upload');

  return contentType ? { bytes, contentType } : null;
});

function invalidImage() {
  return Response.json(
    { message: 'Choose a PNG, JPEG or WebP image up to 1 MB.' },
    { status: 400 },
  );
}

export const imageResponse = Effect.fnUntraced(function* (
  key: string | null,
  extraHeaders: Record<string, string> = {},
) {
  const images = yield* StoredImages;
  const object = key ? yield* images.get(key) : null;

  if (!object) {
    return new Response(null, {
      status: 404,
      headers: { 'cache-control': 'private, no-store' },
    });
  }

  return new Response(object.body as BodyInit, {
    headers: {
      'content-type':
        object.httpMetadata?.contentType ?? 'application/octet-stream',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders,
    },
  });
});

export const handleWorkspaceImage = Effect.fnUntraced(function* (
  request: Request,
  workspaceId: string,
) {
  const rejected = yield* rejectForeignOrigin(request);

  if (rejected) {
    return rejected;
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;

  return yield* workspaceImage(request, workspaceId).pipe(
    Effect.provideService(Actor, actor),
  );
});

const workspaceImage = Effect.fnUntraced(function* (
  request: Request,
  workspaceId: string,
) {
  const workspaces = yield* Workspaces;
  const images = yield* StoredImages;
  const workspace = yield* workspaces.requireWorkspaceOwner(workspaceId);

  if (request.method === 'GET') {
    return yield* imageResponse(workspace.imageKey);
  }

  const image = request.method === 'PUT' ? yield* readUpload(request) : null;

  if (request.method === 'PUT' && !image) {
    return invalidImage();
  }

  yield* images.replace({
    prefix: `workspaces/${workspace.id}`,
    image,
    cleanupEvent: 'workspace_image.cleanup_failed',
    commit: (key) => workspaces.setWorkspaceImage(workspace.id, key),
  });

  return Response.json({ saved: true });
});

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function notFound() {
  return new Response(null, {
    status: 404,
    headers: { 'cache-control': 'private, no-store' },
  });
}

/**
 * Adds an image to a project's library: the request body is the file and
 * `?name=` its file name. Only the project's owners can upload.
 */
export const handleAssetUpload = Effect.fnUntraced(function* (
  request: Request,
  projectId: string,
) {
  if (!uuid.test(projectId)) {
    return notFound();
  }

  const rejected = yield* rejectForeignOrigin(request);

  if (rejected) {
    return rejected;
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;
  const bytes = yield* readAsset(request);
  const image = describeImage(bytes);

  if (!image) {
    return Response.json(
      { message: 'Choose a PNG, JPEG, WebP or GIF image up to 10 MB.' },
      { status: 400 },
    );
  }

  const asset = yield* Assets.use((assets) =>
    assets.uploadAsset(projectId, {
      name: assetName(new URL(request.url).searchParams.get('name')),
      bytes,
      ...image,
    }),
  ).pipe(Effect.provideService(Actor, actor));

  return Response.json(asset, { status: 201 });
});

/** The pass that an agent's shell brings to upload a file. */
function bearerOf(request: Request) {
  return /^Bearer (.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
}

/**
 * Adds an image to a draft: the request body is the file and `?name=` its file
 * name. It has no session. The upload pass it brings says which agent it is
 * from, and `asAgent` runs the rest as that agent.
 */
export const handleDraftImage = Effect.fnUntraced(function* (
  request: Request,
  projectId: string,
  draftId: string,
  asAgent: <A, E>(
    agent: ConnectedAgent,
    effect: Effect.Effect<A, E, BackendServices>,
  ) => Effect.Effect<A, E | ConfigurationError, BackendServices>,
) {
  const pass = bearerOf(request);
  const agent = yield* DraftImages.use((images) =>
    images.readPass(projectId, draftId, pass ?? ''),
  );

  if (!agent) {
    return Response.json(
      { message: new DraftImageError({ reason: 'expired' }).message },
      { status: 401, headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const bytes = yield* readAsset(request);
  const image = yield* asAgent(
    agent,
    DraftImages.use((images) =>
      images.addImage(projectId, draftId, {
        name: assetName(new URL(request.url).searchParams.get('name')),
        bytes,
      }),
    ).pipe(Effect.provideService(Actor, agent.user)),
  );

  return Response.json(image, {
    status: 201,
    headers: { 'cache-control': 'private, no-store' },
  });
});

/** An image from a project's library, for anyone who can read the project. */
export const handleAssetRead = Effect.fnUntraced(function* (
  projectId: string,
  assetId: string,
) {
  if (![projectId, assetId].every((id) => uuid.test(id))) {
    return notFound();
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;
  const object = yield* Assets.use((assets) =>
    assets.readAsset(projectId, assetId),
  ).pipe(Effect.provideService(Actor, actor));

  if (!object) {
    return notFound();
  }

  // Not cached, so every read rechecks access, as for other private images.
  return new Response(object.body as BodyInit, {
    headers: {
      'content-type':
        object.httpMetadata?.contentType ?? 'application/octet-stream',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
});

// Fonts are named by the plugin that keeps them and their contents.
const fontFile = /^([a-z\d-]{1,60})\.([a-f\d]{64})\.woff2$/;

/** A file of a font of a project, for anyone who can read the project. */
export const handleFontRead = Effect.fnUntraced(function* (
  projectId: string,
  name: string,
) {
  const [, plugin, file] = fontFile.exec(name) ?? [];

  if (!uuid.test(projectId) || !plugin || !file) {
    return notFound();
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;
  const object = yield* Fonts.use((fonts) =>
    fonts.readFont(projectId, { plugin, file }),
  ).pipe(Effect.provideService(Actor, actor));

  if (!object) {
    return notFound();
  }

  return new Response(object.body as BodyInit, {
    headers: {
      'content-type': 'font/woff2',
      // Its name says what is in it, so it never changes.
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff',
    },
  });
});

const pluginFolder = /^[a-z\d-]{1,60}$/;
const pluginFile = /^[a-f\d]{64}$/;

/**
 * Keeps a file that someone gives to an action of a plugin: the request body is
 * the file and `?for=` the action. That gets the ID in the answer.
 */
export const handlePluginFileUpload = Effect.fnUntraced(function* (
  request: Request,
  projectId: string,
  plugin: string,
) {
  if (!uuid.test(projectId) || !pluginFolder.test(plugin)) {
    return notFound();
  }

  const { searchParams } = new URL(request.url);
  const action = searchParams.get('for') ?? '';
  const pass = bearerOf(request);
  const agent =
    pass === undefined
      ? undefined
      : yield* AgentTools.use((tools) =>
          tools.readPass({ projectId, plugin, action }, pass),
        );

  // An agent has no session, and no page of another site can have its pass.
  if (pass !== undefined && !agent) {
    return Response.json(
      { message: 'This pass is not valid any more. Get another one.' },
      { status: 401, headers: { 'cache-control': 'private, no-store' } },
    );
  }

  const rejected = agent ? null : yield* rejectForeignOrigin(request);

  if (rejected) {
    return rejected;
  }

  const auth = yield* Auth;
  const actor = agent?.user ?? (yield* auth.requireUser);
  const bytes = yield* readUploaded(request, maximumPluginFileBytes);
  const file = agent
    ? yield* AgentTools.use((tools) =>
        tools.upload(
          projectId,
          plugin,
          action,
          bytes,
          searchParams.get('name'),
          agent.selection,
        ),
      ).pipe(Effect.provideService(Actor, actor))
    : yield* PluginServers.use((plugins) =>
        plugins.uploadFile(projectId, plugin, { action, bytes }),
      ).pipe(Effect.provideService(Actor, actor));

  return Response.json(file, {
    status: 201,
    headers: { 'cache-control': 'private, no-store' },
  });
});

/** What is in a file of a plugin, for people who can see that there. */
export const handlePluginFileRead = Effect.fnUntraced(function* (
  request: Request,
  {
    projectId,
    plugin,
    file,
  }: {
    projectId: string;
    plugin: string;
    file: string;
  },
) {
  if (
    !uuid.test(projectId) ||
    !pluginFolder.test(plugin) ||
    !pluginFile.test(file)
  ) {
    return notFound();
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;
  const object = yield* PluginServers.use((plugins) =>
    plugins.readFile(projectId, plugin, file),
  ).pipe(Effect.provideService(Actor, actor));

  if (!object) {
    return notFound();
  }

  // Its name says what is in it. A browser keeps it, but asks each time, as
  // someone may not be allowed to read it any more.
  const caching = {
    etag: `"${file}"`,
    'cache-control': 'private, no-cache',
  };

  if (request.headers.get('if-none-match')?.includes(caching.etag)) {
    yield* Effect.promise(() => object.body.cancel());

    return new Response(null, { status: 304, headers: caching });
  }

  return new Response(object.body as BodyInit, {
    headers: {
      ...caching,
      // Anybody could have made it, so nothing in it runs on this address.
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment',
      'content-security-policy': "default-src 'none'; sandbox",
      'x-content-type-options': 'nosniff',
    },
  });
});

// Release images are named by their library ID and an image extension.
const releaseImage = /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/;

/** An image or a font a release published, for the project's owners only. */
export const handleReleaseFile = Effect.fnUntraced(function* (
  projectId: string,
  partId: string,
  releaseId: string,
  file: string,
) {
  if (
    ![projectId, partId, releaseId].every((id) => uuid.test(id)) ||
    !(releaseImage.test(file) || fontFile.test(file))
  ) {
    return notFound();
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;
  const object = yield* Sites.use((sites) =>
    sites.readReleaseFile(projectId, partId, releaseId, file),
  ).pipe(Effect.provideService(Actor, actor));

  if (!object) {
    return notFound();
  }

  return new Response(object.body as BodyInit, {
    headers: {
      'content-type':
        object.httpMetadata?.contentType ?? 'application/octet-stream',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
});

/** A release's files as a zip download, for the project's owners only. */
export const handleReleaseExport = Effect.fnUntraced(function* (
  projectId: string,
  partId: string,
  releaseId: string,
) {
  if (![projectId, partId, releaseId].every((id) => uuid.test(id))) {
    return notFound();
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;
  const { filename, bytes } = yield* Sites.use((sites) =>
    sites.exportRelease(projectId, partId, releaseId),
  ).pipe(Effect.provideService(Actor, actor));

  return new Response(bytes, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
});

export const handleApplicationIcon = Effect.fnUntraced(function* (
  request: Request,
  applicationId: string,
) {
  const rejected = yield* rejectForeignOrigin(request);

  if (rejected) {
    return rejected;
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;

  return yield* icon(request, applicationId).pipe(
    Effect.provideService(Actor, actor),
  );
});

const icon = Effect.fnUntraced(function* (
  request: Request,
  applicationId: string,
) {
  const applications = yield* Applications;
  const images = yield* StoredImages;
  const application = yield* applications.requireApplication(
    applicationId,
    request.method === 'GET'
      ? 'workspace.viewProject'
      : 'workspace.manageProject',
  );
  const target = {
    prefix: `applications/${application.id}`,
    cleanupEvent: 'application_icon.cleanup_failed',
  } as const;

  if (request.method === 'GET') {
    const source = new URL(request.url).searchParams.get('source');

    return yield* imageResponse(applicationIcon(application).keyFor(source), {
      // Site icons can be SVG; opened directly, they must not run anything.
      'content-security-policy':
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    });
  }

  if (request.method === 'POST') {
    const image = application.externalUrl
      ? yield* Effect.promise(() => fetchFavicon(application.externalUrl))
      : null;
    const isSameSite = application.faviconUrl === application.externalUrl;

    // A site that is briefly unreachable keeps the icon it already has.
    if (!image && (isSameSite || !application.faviconKey)) {
      return Response.json({ found: false });
    }

    yield* images.replace({
      ...target,
      image,
      commit: (key) => applications.setApplicationFavicon(application, key),
    });

    return Response.json({ found: Boolean(image) });
  }

  const image = request.method === 'PUT' ? yield* readUpload(request) : null;

  if (request.method === 'PUT' && !image) {
    return invalidImage();
  }

  yield* images.replace({
    ...target,
    image,
    commit: (key) => applications.setApplicationUpload(application, key),
  });

  return Response.json({ saved: true });
});
