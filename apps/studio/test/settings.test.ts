import { describe, expect, it } from 'vite-plus/test';
import {
  rewriteSettingsUrl,
  settingsLocation,
  settingsSearchSchema,
} from '../src/routes/_studio/-settings/location';

describe('workspace project settings locations', () => {
  const workspaceId = '12345678-1234-4234-8234-123456789abc';
  const projectId = 'abcdefab-1234-4234-8234-123456789abc';

  it('validates modal destinations and discards malformed return context', () => {
    expect(
      settingsSearchSchema.parse({
        settings: `applications/${projectId}`,
        fromWorkspace: workspaceId,
        icon: 'upload',
      }),
    ).toMatchObject({
      settings: `applications/${projectId}`,
      fromWorkspace: workspaceId,
      icon: 'upload',
    });
    expect(
      settingsSearchSchema.parse({
        settings: 'applications/invalid',
        fromWorkspace: 'invalid',
        icon: 'arbitrary',
      }),
    ).toEqual({
      settings: undefined,
      fromWorkspace: undefined,
      icon: undefined,
    });
  });

  it('recognizes older appended settings paths for redirect compatibility', () => {
    const location = settingsLocation(
      `/projects/${projectId}/pages/${projectId}/settings/applications/${projectId}`,
    );
    expect(location.base).toBe(`/projects/${projectId}/pages/${projectId}`);
    expect(location.scope).toMatchObject({
      section: 'applications',
      applicationId: projectId,
      isNew: false,
      isHub: false,
    });
  });

  it('opens the pages of plugins by their keys', () => {
    for (const settings of ['themeOptions', 'oauth2', 'index']) {
      expect(settingsSearchSchema.parse({ settings })).toEqual({ settings });
    }

    expect(settingsLocation('/settings/index').scope).toBeUndefined();
  });

  it('rejects invalid identifiers and extra nested path segments', () => {
    expect(
      settingsLocation(`/settings/workspaces/${workspaceId}/projects/invalid`)
        .scope,
    ).toBeUndefined();
    expect(
      settingsLocation(
        `/settings/workspaces/${workspaceId}/projects/${projectId}/extra`,
      ).scope,
    ).toBeUndefined();
    expect(
      settingsLocation(
        `/settings/workspaces/${workspaceId}/unknown/${projectId}`,
      ).scope,
    ).toBeUndefined();
  });

  it('preserves existing flat settings destinations', () => {
    expect(
      settingsLocation(`/settings/applications/${projectId}`).scope,
    ).toMatchObject({ section: 'applications', applicationId: projectId });
    expect(
      settingsLocation(`/settings/workspaces/${workspaceId}`).scope,
    ).toMatchObject({ section: 'workspaces', workspaceId });
  });
});

describe('settings appended to other pages', () => {
  const workspaceId = '12345678-1234-4234-8234-123456789abc';
  const projectId = 'abcdefab-1234-4234-8234-123456789abc';
  const rewrite = (path: string) =>
    rewriteSettingsUrl({ url: new URL(path, 'https://studio.test') });

  it('reads them as the settings route, keeping the search', () => {
    expect(
      rewrite(
        `/projects/${projectId}/settings/workspaces/${workspaceId}?icon=upload`,
      )?.href,
    ).toBe(
      `https://studio.test/settings/workspaces/${workspaceId}?icon=upload`,
    );
    expect(rewrite(`/workspaces/${workspaceId}/settings`)?.pathname).toBe(
      '/settings',
    );
  });

  it('leaves settings URLs and other pages alone', () => {
    expect(rewrite('/settings/appearance')).toBeUndefined();
    expect(rewrite(`/projects/${projectId}/settingsish`)).toBeUndefined();
    expect(rewrite(`/projects/${projectId}`)).toBeUndefined();
  });
});
