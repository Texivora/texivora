import { describe, expect, it } from 'vite-plus/test';
import {
  tabHref,
  tabIdentity,
} from '../src/routes/_studio/-components/tabs/location';

describe('Studio tab locations', () => {
  it('excludes settings state while preserving the background editor view', () => {
    const href = tabHref(
      '/projects/p/pages/q?node=shape&zoom=0.6&settings=applications/p&fromWorkspace=w&workspace=w&settingsQuery=portal&icon=upload&confirmType=cms',
    );
    expect(href).toBe('/projects/p/pages/q?node=shape&zoom=0.6');
  });

  it('retains page and viewport state while excluding temporary creation flows', () => {
    const href = tabHref(
      '/projects/p/pages/q?node=shape&canvas=split&zoom=0.6&createProject=true&creationStep=details&panel=new-page&type=application',
    );
    const url = new URL(href, 'https://example.test');
    expect(url.pathname).toBe('/projects/p/pages/q');
    expect(url.searchParams.get('node')).toBe('shape');
    expect(url.searchParams.get('zoom')).toBe('0.6');
    expect(url.searchParams.has('createProject')).toBe(false);
    expect(url.searchParams.has('panel')).toBe(false);
    expect(url.searchParams.has('type')).toBe(false);
  });

  it('keeps resource identity across pages and independent workspace routes', () => {
    const id = '12345678-1234-1234-1234-123456789abc';
    expect(tabIdentity(`/projects/${id}/pages/home`)).toMatchObject({
      key: `project:${id}`,
      projectId: id,
    });
    expect(tabIdentity(`/workspaces/${id}`)).toMatchObject({
      key: `workspace:${id}`,
      workspaceId: id,
    });
    expect(tabIdentity('/projects')).toEqual({ key: '/projects' });
  });
});
