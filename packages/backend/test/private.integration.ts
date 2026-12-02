import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, describe, expect, it } from 'vite-plus/test';
import { createPrivateBackend, type OperationName } from '../src/private';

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
const memberInputs = {
  getFeedbackAccess: undefined,
  listWorkspaces: undefined,
  listApplications: undefined,
  searchWorkspaceSettings: {},
  searchApplicationSettings: {},
  saveWorkspace: { value: { name: 'Studio' } },
  deleteWorkspace: { id },
  saveApplication: { workspaceId: id, value: application },
  setApplicationIconSource: { id, source: 'monogram' },
  inviteClient: { applicationId: id, email: 'client@example.test' },
  acceptInvitation: { token: id },
  listApplicationAccess: { applicationId: id },
  revokeApplicationAccess: { applicationId: id, userId: id },
} satisfies Record<
  Exclude<OperationName, 'getSession' | 'getInvitation'>,
  unknown
>;

describe('private backend', () => {
  it.each(Object.entries(memberInputs))(
    'refuses %s without a session',
    async (name, input) => {
      await expect(
        backend.call(name as OperationName, input as never, request()),
      ).rejects.toThrow('Sign in to continue.');
    },
  );

  it('rejects invalid input before running an operation', async () => {
    await expect(
      backend.call('acceptInvitation', { token: 'invalid' }, request()),
    ).rejects.toThrow('Invalid request input.');
  });

  it('hides configuration failures', async () => {
    const broken = createPrivateBackend({
      ...environment,
      BETTER_AUTH_URL: 'invalid',
    } as typeof environment);

    await expect(
      broken.call('getSession', undefined, request()),
    ).rejects.toThrow('Your request could not be completed. Please try again.');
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
});
