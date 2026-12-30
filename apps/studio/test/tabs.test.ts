import { describe, expect, it } from 'vite-plus/test';
import {
  isStudioPath,
  resourceKey,
  tabHref,
  tabProject,
  tabResource,
} from '../src/routes/_studio/-components/tabs/location';
import {
  decodePane,
  encodePane,
  paneHref,
  paneResource,
} from '../src/routes/_studio/projects/-utils/split';

describe('Studio tab locations', () => {
  it('excludes settings state while preserving the background editor view', () => {
    const href = tabHref(
      '/projects/p/pages/q?node=shape&zoom=0.6&settings=applications/p&fromWorkspace=w&workspace=w&settingsQuery=portal&icon=upload',
    );
    expect(href).toBe('/projects/p/pages/q?node=shape&zoom=0.6');
  });

  it('retains page and viewport state while excluding temporary creation flows', () => {
    const href = tabHref(
      '/projects/p/pages/q?node=shape&canvas=split&zoom=0.6&createProject=true&creationStep=details&panel=new-page&start=website',
    );
    const url = new URL(href, 'https://example.test');
    expect(url.pathname).toBe('/projects/p/pages/q');
    expect(url.searchParams.get('node')).toBe('shape');
    expect(url.searchParams.get('zoom')).toBe('0.6');
    expect(url.searchParams.has('createProject')).toBe(false);
    expect(url.searchParams.has('panel')).toBe(false);
    expect(url.searchParams.has('start')).toBe(false);
  });

  it('reads which resource a tab shows from its link', () => {
    const id = '12345678-1234-1234-1234-123456789abc';
    expect(tabResource(`/projects/${id}/apps/web/pages/home?zoom=1`)).toEqual({
      kind: 'page',
      projectId: id,
      partId: 'web',
      pageId: 'home',
    });
    expect(
      tabResource(`/projects/${id}/apps/web/pages/home/settings/seo`),
    ).toMatchObject({ kind: 'page', pageId: 'home' });
    expect(tabResource(`/projects/${id}/apps/web/releases?release=r1`)).toEqual(
      { kind: 'releases', projectId: id, partId: 'web', releaseId: 'r1' },
    );
    expect(tabResource(`/projects/${id}/apps/web/domains`)).toEqual({
      kind: 'domains',
      projectId: id,
      partId: 'web',
    });
    expect(tabResource(`/projects/${id}/apps/web/redirects`)).toMatchObject({
      kind: 'redirects',
    });
    expect(tabResource(`/projects/${id}/apps/web`)).toEqual({
      kind: 'app',
      projectId: id,
      partId: 'web',
    });
    expect(tabResource(`/projects/${id}`)).toEqual({
      kind: 'project',
      projectId: id,
    });
    expect(tabResource(`/projects/${id}/theme?scheme=dark`)).toEqual({
      kind: 'screen',
      screen: 'theme',
      projectId: id,
    });
    // The asset library is its own resource, so it gets its own tab.
    expect(tabResource(`/projects/${id}/assets?preview=${id}`)).toEqual({
      kind: 'screen',
      screen: 'assets',
      projectId: id,
    });
    expect(tabResource(`/projects/${id}/plugins`)).toEqual({
      kind: 'plugins',
      projectId: id,
    });

    // An open pack is the same plugin however its address is written.
    for (const plugin of ['iconify:tabler', 'iconify%3Atabler']) {
      expect(tabResource(`/projects/${id}/plugins/${plugin}?q=tab`)).toEqual({
        kind: 'plugins',
        projectId: id,
        pluginId: 'iconify:tabler',
      });
    }

    expect(tabResource(`/projects/${id}/plugins/upload`)).toEqual({
      kind: 'plugins',
      projectId: id,
    });
    expect(tabResource(`/workspaces/${id}`)).toEqual({
      kind: 'workspace',
      workspaceId: id,
    });
    expect(tabResource('/workspaces?editor=new')).toEqual({
      kind: 'workspaces',
    });
    expect(tabResource('/projects')).toEqual({ kind: 'projects' });
    expect(tabProject(`/projects/${id}/apps/web/releases`)).toBe(id);
    expect(tabProject('/projects')).toBeUndefined();
  });

  it('keeps the Releases list and each release as separate resources', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const releases = `/projects/${id}/apps/web/releases`;

    expect(resourceKey(`${releases}?status=failed`)).toBe(
      resourceKey(releases),
    );
    expect(resourceKey(`${releases}?release=r1`)).not.toBe(
      resourceKey(releases),
    );
    expect(resourceKey(`${releases}?release=r1`)).not.toBe(
      resourceKey(`${releases}?release=r2`),
    );
  });

  it('opens only Studio paths in Studio tabs', () => {
    expect(isStudioPath('/projects/p/apps/a')).toBe(true);
    expect(isStudioPath('/workspaces')).toBe(true);
    expect(isStudioPath('/login')).toBe(false);
    expect(isStudioPath('/projectsx')).toBe(false);
  });
});

describe('split panes', () => {
  it('opens the theme beside any of the project resources', () => {
    const id = '00000000-0000-4000-8000-000000000000';

    expect(encodePane({ kind: 'theme' })).toBe('theme');
    expect(decodePane('theme')).toEqual({ kind: 'theme' });
    expect(paneResource(`/projects/${id}/theme`)).toEqual({ kind: 'theme' });
    expect(paneHref(id, { kind: 'theme' })).toBe(`/projects/${id}/theme`);
    expect(decodePane('theme:extra')).toBeNull();
  });
});
