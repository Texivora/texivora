import { starterTheme } from '@texivora/kernel';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, describe, expect, it } from 'vite-plus/test';
import { createPrivateBackend, type OperationCalls } from '../src/private';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['WORKSPACE_IMAGES'],
  }),
);
const environment = {
  DB: await runtime.getD1Database('DB'),
  WORKSPACE_IMAGES: (await runtime.getR2Bucket(
    'WORKSPACE_IMAGES',
  )) as unknown as R2Bucket,
  BETTER_AUTH_SECRET: crypto.randomUUID(),
  BETTER_AUTH_URL: 'http://localhost:3000',
};
const backend = createPrivateBackend(environment);

afterAll(() => runtime.dispose());

function request() {
  return { executionId: crypto.randomUUID(), headers: new Headers() };
}

const id = crypto.randomUUID();
const application = {
  name: 'Site',
  description: '',
  externalUrl: 'https://example.com',
};
const operations = backend.operations(request());
type Calls<Category extends keyof OperationCalls> = Record<
  keyof OperationCalls[Category],
  () => Promise<unknown>
>;
// A new operation must be listed here, or the types fail.
const memberCalls = {
  agents: {
    list: () => operations.agents.list(),
    describe: () =>
      operations.agents.describe({ id: 'agent', scope: 'projects:read' }),
    disconnect: () => operations.agents.disconnect({ id: 'agent' }),
    clearSave: () => operations.agents.clearSave({ id }),
    setAccess: () => operations.agents.setAccess({ access: 'draft' }),
    setWorkspaceAccess: () =>
      operations.agents.setWorkspaceAccess({ id, access: 'draft' }),
    setProjectAccess: () =>
      operations.agents.setProjectAccess({ id, access: 'draft' }),
  },
  agentTools: {
    parts: () => operations.agentTools.parts({ projectId: id }),
    list: () => operations.agentTools.list({ projectId: id }),
    call: () =>
      operations.agentTools.call({ projectId: id, tool: 'tool', input: {} }),
    prepareUpload: () =>
      operations.agentTools.prepareUpload({
        projectId: id,
        tool: 'tool',
        value: 'file',
      }),
    waiting: () => operations.agentTools.waiting({ projectId: id }),
    accept: () =>
      operations.agentTools.accept({ projectId: id, id, seen: 'x' }),
    discard: () => operations.agentTools.discard({ projectId: id, id }),
  },
  appearance: {
    get: () => operations.appearance.get(),
    save: () => operations.appearance.save({ iconShape: 'square' }),
  },
  appDrafts: {
    list: () => operations.appDrafts.list({ projectId: id }),
    start: () => operations.appDrafts.start({ projectId: id, name: 'App' }),
    startEdits: () =>
      operations.appDrafts.startEdits({ projectId: id, partId: id }),
    reviewEdits: () =>
      operations.appDrafts.reviewEdits({ projectId: id, draftId: id }),
    previewSaved: () =>
      operations.appDrafts.previewSaved({ projectId: id, draftId: id }),
    acceptEdits: () =>
      operations.appDrafts.acceptEdits({
        projectId: id,
        draftId: id,
        version: '',
        ids: [],
      }),
    addPage: () =>
      operations.appDrafts.addPage({
        projectId: id,
        draftId: id,
        name: 'About',
      }),
    changePage: () =>
      operations.appDrafts.changePage({
        projectId: id,
        draftId: id,
        pageId: id,
      }),
    removePage: () =>
      operations.appDrafts.removePage({
        projectId: id,
        draftId: id,
        pageId: id,
      }),
    readPage: () =>
      operations.appDrafts.readPage({ projectId: id, draftId: id, pageId: id }),
    photographPage: () =>
      operations.appDrafts.photographPage({
        projectId: id,
        draftId: id,
        pageId: id,
      }),
    addComponent: () =>
      operations.appDrafts.addComponent({
        projectId: id,
        draftId: id,
        name: 'Card',
      }),
    changeComponent: () =>
      operations.appDrafts.changeComponent({
        projectId: id,
        draftId: id,
        componentId: id,
      }),
    removeComponent: () =>
      operations.appDrafts.removeComponent({
        projectId: id,
        draftId: id,
        componentId: id,
      }),
    readContents: () =>
      operations.appDrafts.readContents({ projectId: id, draftId: id }),
    addCollection: () =>
      operations.appDrafts.addCollection({
        projectId: id,
        draftId: id,
        name: 'Posts',
        fields: [{ name: 'Title', type: 'text' }],
      }),
    changeCollection: () =>
      operations.appDrafts.changeCollection({
        projectId: id,
        draftId: id,
        collectionId: id,
      }),
    removeCollection: () =>
      operations.appDrafts.removeCollection({
        projectId: id,
        draftId: id,
        collectionId: id,
      }),
    readCollection: () =>
      operations.appDrafts.readCollection({
        projectId: id,
        draftId: id,
        collectionId: id,
      }),
    addItems: () =>
      operations.appDrafts.addItems({
        projectId: id,
        draftId: id,
        collectionId: id,
        items: [{ values: {} }],
      }),
    changeItem: () =>
      operations.appDrafts.changeItem({
        projectId: id,
        draftId: id,
        itemId: id,
      }),
    removeItem: () =>
      operations.appDrafts.removeItem({
        projectId: id,
        draftId: id,
        itemId: id,
      }),
    addVariable: () =>
      operations.appDrafts.addVariable({
        projectId: id,
        draftId: id,
        name: 'All posts',
        source: { type: 'value', value: 1 },
      }),
    changeVariable: () =>
      operations.appDrafts.changeVariable({
        projectId: id,
        draftId: id,
        variableId: id,
      }),
    downloadImage: () =>
      operations.appDrafts.downloadImage({
        projectId: id,
        draftId: id,
        address: 'acme.com/team.jpg',
      }),
    prepareUpload: () =>
      operations.appDrafts.prepareUpload({ projectId: id, draftId: id }),
    listImages: () =>
      operations.appDrafts.listImages({ projectId: id, draftId: id }),
    listPluginActions: () =>
      operations.appDrafts.listPluginActions({ projectId: id }),
    askPlugin: () =>
      operations.appDrafts.askPlugin({
        projectId: id,
        pluginId: 'seo',
        query: 'site',
      }),
    usePlugin: () =>
      operations.appDrafts.usePlugin({
        projectId: id,
        draftId: id,
        pluginId: 'seo',
        action: 'saveSite',
      }),
    changeRedirects: () =>
      operations.appDrafts.changeRedirects({ projectId: id, draftId: id }),
    removeImage: () =>
      operations.appDrafts.removeImage({
        projectId: id,
        draftId: id,
        assetId: id,
      }),
    removeVariable: () =>
      operations.appDrafts.removeVariable({
        projectId: id,
        draftId: id,
        variableId: id,
      }),
    rename: () =>
      operations.appDrafts.rename({
        projectId: id,
        draftId: id,
        name: 'Renamed',
      }),
    undoChange: () =>
      operations.appDrafts.undoChange({ projectId: id, draftId: id, id }),
    preview: () => operations.appDrafts.preview({ projectId: id, draftId: id }),
    accept: () =>
      operations.appDrafts.accept({ projectId: id, draftId: id, version: '' }),
    discard: () => operations.appDrafts.discard({ projectId: id, draftId: id }),
  },
  drafts: {
    apply: () => operations.drafts.apply({ projectId: id, draftId: id }),
    checkTheme: () =>
      operations.drafts.checkTheme({ projectId: id, theme: starterTheme() }),
    proposeTheme: () =>
      operations.drafts.proposeTheme({
        projectId: id,
        revision: 1,
        theme: starterTheme(),
      }),
    askForTheme: () => operations.drafts.askForTheme({ projectId: id }),
    latestTheme: () => operations.drafts.latestTheme({ projectId: id }),
    readTheme: () => operations.drafts.readTheme({ projectId: id, id }),
    discardTheme: () => operations.drafts.discardTheme({ projectId: id, id }),
  },
  members: {
    list: () => operations.members.list({ workspaceId: id }),
    remove: () => operations.members.remove({ workspaceId: id, userId: id }),
  },
  applicationAccess: {
    list: () => operations.applicationAccess.list({ applicationId: id }),
    revoke: () =>
      operations.applicationAccess.revoke({ applicationId: id, userId: id }),
    role: () =>
      operations.applicationAccess.role({
        applicationId: id,
        userId: id,
        role: 'editor',
      }),
  },
  collections: {
    list: () => operations.collections.list({ projectId: id, partId: id }),
    activity: () =>
      operations.collections.activity({
        projectId: id,
        partId: id,
        environment: 'live',
      }),
    updateSites: () =>
      operations.collections.updateSites({
        projectId: id,
        collectionIds: [id],
      }),
    get: () =>
      operations.collections.get({
        projectId: id,
        partId: id,
        collectionId: id,
      }),
    create: () =>
      operations.collections.create({
        projectId: id,
        partId: id,
        name: 'Posts',
        fields: [{ id, name: 'Title', type: 'text' }],
      }),
    save: () =>
      operations.collections.save({
        projectId: id,
        partId: id,
        collectionId: id,
        expectedRevision: 1,
        name: 'Posts',
        fields: [{ id, name: 'Title', type: 'text' }],
      }),
    preview: () =>
      operations.collections.preview({
        projectId: id,
        partId: id,
        collectionId: id,
        fields: [{ id, name: 'Title', type: 'text' }],
      }),
    eraseField: () =>
      operations.collections.eraseField({
        projectId: id,
        partId: id,
        collectionId: id,
        fieldId: id,
        expectedRevision: 1,
      }),
    delete: () =>
      operations.collections.delete({
        projectId: id,
        partId: id,
        collectionId: id,
        expectedRevision: 1,
      }),
  },
  items: {
    list: () =>
      operations.items.list({ projectId: id, partId: id, collectionId: id }),
    reorder: () =>
      operations.items.reorder({
        projectId: id,
        partId: id,
        collectionId: id,
        itemIds: [id],
      }),
    sample: () =>
      operations.items.sample({ projectId: id, partId: id, collectionId: id }),
    copy: () =>
      operations.items.copy({ projectId: id, partId: id, collectionId: id }),
    deleteMany: () =>
      operations.items.deleteMany({
        projectId: id,
        partId: id,
        collectionId: id,
        itemIds: [id],
      }),
    get: () =>
      operations.items.get({
        projectId: id,
        partId: id,
        collectionId: id,
        itemId: id,
      }),
    create: () =>
      operations.items.create({
        projectId: id,
        partId: id,
        collectionId: id,
        values: {},
      }),
    save: () =>
      operations.items.save({
        projectId: id,
        partId: id,
        collectionId: id,
        itemId: id,
        expectedRevision: 1,
        values: {},
      }),
    publish: () =>
      operations.items.publish({
        projectId: id,
        partId: id,
        collectionId: id,
        itemId: id,
        expectedRevision: 1,
      }),
    unpublish: () =>
      operations.items.unpublish({
        projectId: id,
        partId: id,
        collectionId: id,
        itemId: id,
      }),
    delete: () =>
      operations.items.delete({
        projectId: id,
        partId: id,
        collectionId: id,
        itemId: id,
        expectedRevision: 1,
      }),
  },
  applications: {
    list: () => operations.applications.list(),
    search: () => operations.applications.search({}),
    limits: () => operations.applications.limits({ projectId: id }),
    save: () =>
      operations.applications.save({ workspaceId: id, value: application }),
    setIconSource: () =>
      operations.applications.setIconSource({ id, source: 'monogram' }),
    setMonogram: () =>
      operations.applications.setMonogram({ id, color: '#2563eb' }),
  },
  assets: {
    list: () => operations.assets.list({ projectId: id }),
    delete: () => operations.assets.delete({ projectId: id, assetId: id }),
  },
  sources: {
    ask: () =>
      operations.sources.ask({
        projectId: id,
        source: { plugin: 'Link preview', author: 'Texivora', key: 'preview' },
        question: 'https://example.com/',
      }),
  },
  feedback: { getAccess: () => operations.feedback.getAccess() },
  invitations: {
    create: () =>
      operations.invitations.create({
        applicationId: id,
        email: 'client@example.test',
        role: 'viewer',
      }),
    accept: () => operations.invitations.accept({ token: id }),
  },
  projects: {
    list: () => operations.projects.list(),
    canvasView: () =>
      operations.projects.canvasView({ id, canvasView: 'overview' }),
    linkTarget: () => operations.projects.linkTarget({ id, linkTarget: 'new' }),
    create: () =>
      operations.projects.create({
        workspaceId: id,
        value: { name: 'Project', description: '', start: 'website' },
      }),
  },
  parts: {
    add: () => operations.parts.add({ projectId: id, kind: 'mobile' }),
    copy: () =>
      operations.parts.copy({
        projectId: id,
        sourcePartId: id,
        kind: 'mobile',
      }),
    archive: () =>
      operations.parts.archive({
        projectId: id,
        partId: id,
        expectedRevision: 1,
      }),
    restore: () =>
      operations.parts.restore({
        projectId: id,
        partId: id,
        expectedRevision: 1,
      }),
    rename: () =>
      operations.parts.rename({
        projectId: id,
        partId: id,
        expectedRevision: 1,
        name: 'Admin',
      }),
  },
  pages: {
    contents: () =>
      operations.pages.contents({ projectId: id, partId: id, pageId: id }),
    previewContents: () =>
      operations.pages.previewContents({
        projectId: id,
        partId: id,
        pageId: id,
        changes: [],
      }),
    saveContents: () =>
      operations.pages.saveContents({
        projectId: id,
        partId: id,
        pageId: id,
        expectedRevision: 1,
        changes: [{ kind: 'text', id: 'text', words: ['Hello'] }],
      }),
    delete: () =>
      operations.pages.delete({
        projectId: id,
        partId: id,
        pageId: id,
        expectedRevision: 1,
      }),
    get: () => operations.pages.get({ projectId: id, partId: id, pageId: id }),
    list: () => operations.pages.list({ projectId: id, partId: id }),
    photograph: () =>
      operations.pages.photograph({
        projectId: id,
        partId: id,
        pageId: id,
      }),
    targets: () => operations.pages.targets({ projectId: id }),
    create: () =>
      operations.pages.create({ projectId: id, partId: id, name: 'Page' }),
    save: () =>
      operations.pages.save({
        projectId: id,
        partId: id,
        pageId: id,
        expectedRevision: 1,
        name: 'Page',
        document: {
          version: 1,
          nodes: [
            {
              id: 'root',
              type: 'container',
              parentId: null,
              layout: 'vertical',
              gap: 'medium',
              padding: 'medium',
            },
          ],
        },
      }),
  },
  queries: {
    preview: () =>
      operations.queries.preview({
        projectId: id,
        partId: id,
        query: 'SELECT 1',
      }),
  },
  fonts: { list: () => operations.fonts.list({ projectId: id }) },
  icons: {
    list: () => operations.icons.list({ projectId: id }),
    read: () =>
      operations.icons.read({
        projectId: id,
        pack: id,
        digest: `sha256:${'0'.repeat(64)}`,
        file: 0,
      }),
  },
  plugins: {
    list: () => operations.plugins.list({ projectId: id }),
    find: () => operations.plugins.find({ projectId: id }),
    add: () => operations.plugins.add({ projectId: id, pluginId: id }),
    runForWorkspace: () =>
      operations.plugins.runForWorkspace({
        workspaceId: id,
        pluginId: id,
        request: { kind: 'query', name: 'list' },
      }),
    run: () =>
      operations.plugins.run({
        projectId: id,
        pluginId: id,
        request: { kind: 'query', name: 'list' },
      }),
    installForWorkspace: () =>
      operations.plugins.installForWorkspace({ projectId: id, pluginId: id }),
    startPack: () =>
      operations.plugins.startPack({
        projectId: id,
        pack: {
          name: 'Shapes',
          version: '1',
          author: { name: 'Someone' },
          license: { name: 'MIT', url: 'https://example.com/license' },
          icons: 1,
          samples: {},
        },
      }),
    discardPack: () =>
      operations.plugins.discardPack({ projectId: id, pluginId: id }),
    readIcons: () =>
      operations.plugins.readIcons({ projectId: id, pluginId: id, file: 0 }),
    startIconChange: () =>
      operations.plugins.startIconChange({
        projectId: id,
        pluginId: id,
        change: { version: '1.0.0', icons: 1, samples: {} },
      }),
    storeIcons: () =>
      operations.plugins.storeIcons({
        projectId: id,
        pluginId: id,
        file: 0,
        icons: {},
      }),
    finishPack: () =>
      operations.plugins.finishPack({
        projectId: id,
        pluginId: id,
        contents: { names: ['dot'], aliases: {}, license: 'MIT' },
      }),
    change: () =>
      operations.plugins.change({
        projectId: id,
        pluginId: id,
        changes: { details: { name: 'Shapes' }, projects: null },
      }),
    delete: () => operations.plugins.delete({ projectId: id, pluginId: id }),
    install: () => operations.plugins.install({ projectId: id, pluginId: id }),
    remove: () =>
      operations.plugins.remove({ projectId: id, installationId: id }),
  },
  session: {},
  sites: {
    publish: () =>
      operations.sites.publish({
        projectId: id,
        partId: id,
        siteSlug: 'member-site',
      }),
    unpublish: () => operations.sites.unpublish({ projectId: id, partId: id }),
    changeAddress: () =>
      operations.sites.changeAddress({
        projectId: id,
        partId: id,
        siteSlug: 'member-site',
      }),
    autoPublish: () =>
      operations.sites.autoPublish({
        projectId: id,
        partId: id,
        autoPublish: true,
      }),
    publishSaved: () =>
      operations.sites.publishSaved({ projectId: id, partId: id }),
    releases: () => operations.sites.releases({ projectId: id, partId: id }),
    usingField: () =>
      operations.sites.usingField({
        projectId: id,
        collectionId: id,
        fieldId: id,
      }),
    restore: () =>
      operations.sites.restore({ projectId: id, partId: id, releaseId: id }),
    read: () =>
      operations.sites.read({ projectId: id, partId: id, releaseId: id }),
  },
  activity: {
    list: () => operations.activity.list({ projectId: id }),
    open: () => operations.activity.open({ projectId: id, key: 'theme:1' }),
    draw: () =>
      operations.activity.draw({
        projectId: id,
        key: 'theme:1',
        version: 'after',
      }),
    recover: () =>
      operations.activity.recover({
        projectId: id,
        key: 'theme:1',
        version: 'before',
        ids: ['theme'],
      }),
  },
  themes: {
    get: () => operations.themes.get({ projectId: id }),
    save: () =>
      operations.themes.save({
        projectId: id,
        expectedRevision: 1,
        theme: starterTheme(),
      }),
    readWebsite: () =>
      operations.themes.readWebsite({ projectId: id, address: 'acme.com' }),
  },
  variables: {
    get: () => operations.variables.get({ projectId: id }),
    save: () =>
      operations.variables.save({
        projectId: id,
        expectedRevision: 0,
        variables: { version: 1, variables: [] },
      }),
  },
  components: {
    get: () => operations.components.get({ projectId: id }),
    save: () =>
      operations.components.save({
        projectId: id,
        expectedRevision: 0,
        components: { version: 1, components: [] },
      }),
  },
  jobs: {
    control: () => operations.jobs.control({ id, action: 'pause' }),
    list: () => operations.jobs.list(),
    start: () =>
      operations.jobs.start({
        id,
        projectId: id,
        partId: id,
        collectionId: id,
        count: 1,
        prompt: '',
      }),
  },
  workspaces: {
    list: () => operations.workspaces.list(),
    search: () => operations.workspaces.search({}),
    save: () => operations.workspaces.save({ value: { name: 'Studio' } }),
    delete: () => operations.workspaces.delete({ id }),
    canvasView: () =>
      operations.workspaces.canvasView({ id, canvasView: null }),
    linkTarget: () =>
      operations.workspaces.linkTarget({ id, linkTarget: null }),
  },
  redirects: {
    list: () => operations.redirects.list({ projectId: id, partId: id }),
    save: () =>
      operations.redirects.save({
        projectId: id,
        partId: id,
        source: '/old',
        target: '/new',
      }),
    remove: () =>
      operations.redirects.remove({
        projectId: id,
        partId: id,
        source: '/old',
      }),
  },
  domains: {
    list: () => operations.domains.list({ projectId: id, partId: id }),
    add: () =>
      operations.domains.add({
        projectId: id,
        partId: id,
        domain: 'www.example.com',
      }),
    check: () => operations.domains.check({ projectId: id, domainId: id }),
    remove: () => operations.domains.remove({ projectId: id, domainId: id }),
  },
} satisfies {
  [Category in keyof OperationCalls]: Category extends
    | 'appearance'
    | 'collections'
    | 'components'
    | 'domains'
    | 'items'
    | 'pages'
    | 'activity'
    | 'themes'
    | 'variables'
    ? Calls<Category>
    : Omit<Calls<Category>, 'get'>;
};
const memberCases = Object.entries(memberCalls).flatMap(([category, calls]) =>
  Object.entries(calls).map(
    ([action, call]) => [`${category}.${action}`, call] as const,
  ),
);

describe('private backend', () => {
  it.each(memberCases)('refuses %s without a session', async (_name, call) => {
    await expect(call()).rejects.toThrow('Sign in to continue.');
  });

  it('rejects invalid input before running an operation', async () => {
    await expect(
      operations.invitations.accept({ token: 'invalid' }),
    ).rejects.toThrow('Invalid request input.');
  });

  it('accepts the hex IDs of database-made parts, and only those', async () => {
    // Starter and backfilled Backends get 32-character hex IDs, not UUIDs.
    const hexId = crypto.randomUUID().replaceAll('-', '');

    for (const partId of [hexId, id]) {
      await expect(
        operations.parts.archive({
          projectId: id,
          partId,
          expectedRevision: 1,
        }),
      ).rejects.toThrow('Sign in to continue.');
    }

    for (const partId of [hexId.toUpperCase(), `${hexId}0`, 'backend']) {
      await expect(
        operations.parts.archive({
          projectId: id,
          partId,
          expectedRevision: 1,
        }),
      ).rejects.toThrow('Invalid request input.');
    }
  });

  it('rejects input to an operation that takes none', async () => {
    const list = operations.workspaces.list as (
      input: unknown,
    ) => Promise<unknown>;

    await expect(list({ userId: id })).rejects.toThrow(
      'Invalid request input.',
    );
  });

  it('lets a signed-out visitor call anonymous operations', async () => {
    expect(await operations.session.get()).toBeNull();
  });

  it('hides configuration failures', async () => {
    const broken = createPrivateBackend({
      ...environment,
      BETTER_AUTH_URL: 'invalid',
    } as typeof environment);

    await expect(broken.operations(request()).session.get()).rejects.toThrow(
      'Your request could not be completed. Please try again.',
    );
  });

  it('shows the cause of an unexpected failure only in development', async () => {
    const broken = createPrivateBackend(
      { ...environment, BETTER_AUTH_URL: 'invalid' } as typeof environment,
      { revealErrors: true },
    );
    const failure = broken.operations(request()).session.get();

    await expect(failure).rejects.toThrow(
      'Your request could not be completed. Please try again. The configuration is invalid.',
    );
  });

  it('refuses release exports without a session or with invalid IDs', async () => {
    const url = `http://localhost:3000/api/projects/${id}/apps/${id}/releases/${id}/export`;
    expect(
      (await backend.handleReleaseExport(new Request(url), id, id, id)).status,
    ).toBe(401);
    expect(
      (await backend.handleReleaseExport(new Request(url), id, 'x', id)).status,
    ).toBe(404);
    expect(
      (
        await backend.handleReleaseExport(
          new Request(url, { method: 'POST' }),
          id,
          id,
          id,
        )
      ).status,
    ).toBe(405);
  });

  it('refuses image changes from another origin', async () => {
    const response = await backend.handleWorkspaceImage(
      new Request(`http://localhost:3000/api/workspaces/${id}/image`, {
        method: 'DELETE',
        headers: { origin: 'https://evil.example' },
      }),
      id,
    );

    expect(response.status).toBe(403);
  });

  it('refuses HEAD requests, which must not remove images', async () => {
    const options = {
      method: 'HEAD',
      headers: { origin: 'http://localhost:3000' },
    };
    const image = await backend.handleWorkspaceImage(
      new Request(`http://localhost:3000/api/workspaces/${id}/image`, options),
      id,
    );
    const icon = await backend.handleApplicationIcon(
      new Request(`http://localhost:3000/api/applications/${id}/icon`, options),
      id,
    );

    expect([image.status, icon.status]).toEqual([405, 405]);
  });

  it('requires a session for image and icon reads', async () => {
    const image = await backend.handleWorkspaceImage(
      new Request(`http://localhost:3000/api/workspaces/${id}/image`),
      id,
    );
    const icon = await backend.handleApplicationIcon(
      new Request(`http://localhost:3000/api/applications/${id}/icon`),
      id,
    );

    expect([image.status, icon.status]).toEqual([401, 401]);
  });

  it('guards the asset library like other images', async () => {
    const foreign = await backend.handleAssetUpload(
      new Request(`http://localhost:3000/api/projects/${id}/assets`, {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
        body: new Uint8Array([1]),
      }),
      id,
    );
    const head = await backend.handleAssetRead(
      new Request(`http://localhost:3000/api/projects/${id}/assets/${id}`, {
        method: 'HEAD',
      }),
      id,
      id,
    );
    const signedOut = await backend.handleAssetRead(
      new Request(`http://localhost:3000/api/projects/${id}/assets/${id}`),
      id,
      id,
    );
    const malformed = await backend.handleAssetRead(
      new Request('http://localhost:3000/api/projects/x/assets/y'),
      'x',
      'y',
    );

    expect([
      foreign.status,
      head.status,
      signedOut.status,
      malformed.status,
    ]).toEqual([403, 405, 401, 404]);
  });
});
