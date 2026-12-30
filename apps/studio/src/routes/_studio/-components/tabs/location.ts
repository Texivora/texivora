/** What a tab shows, read from its path. */
export type TabResource =
  | { kind: 'page'; projectId: string; partId: string; pageId: string }
  | {
      kind: 'releases';
      projectId: string;
      partId: string;
      /** The release open in the list, if one was chosen. */
      releaseId?: string | undefined;
    }
  | { kind: 'domains' | 'redirects'; projectId: string; partId: string }
  /** A screen of a site that a plugin adds. */
  | { kind: 'site'; projectId: string; partId: string; screen: string }
  | { kind: 'app'; projectId: string; partId: string }
  /** An app an agent built, before it is added. */
  | { kind: 'draft'; projectId: string; draftId: string }
  /** A screen of the project that a plugin draws. */
  | { kind: 'screen'; projectId: string; screen: string }
  | {
      kind: 'plugins';
      projectId: string;
      /** The plugin shown beside the others, if one was chosen. */
      pluginId?: string | undefined;
    }
  | {
      kind: 'data';
      projectId: string;
      /** The collection shown, if one was chosen. */
      collectionId?: string | undefined;
    }
  | { kind: 'variable'; projectId: string; variableId: string }
  | { kind: 'project'; projectId: string }
  | { kind: 'workspace'; workspaceId: string }
  | { kind: 'workspaces' }
  | { kind: 'projects' };

const siteScreenPath =
  /^\/projects\/([0-9a-f-]{36})\/apps\/([^/?#]+)\/site\/([^/?#]+)(?:[/?#]|$)/;
const projectPath =
  /^\/projects\/([0-9a-f-]{36})(?:\/apps\/([^/?#]+)(?:\/(?:pages\/([^/?#]+)|(releases|domains|redirects)))?|\/(?!(?:apps|drafts|pages)\b)([a-z][a-z\d]*)(?:\/([^/?#]+))?)?(?:[/?#]|$)/i;
const variablePath =
  /^\/projects\/([0-9a-f-]{36})\/data\/variables\/([0-9a-f-]{36})(?:[/?#]|$)/;
const draftPath =
  /^\/projects\/([0-9a-f-]{36})\/drafts\/([0-9a-f-]{36})(?:[/?#]|$)/;
const workspacePath = /^\/workspaces\/([0-9a-f-]{36})(?:[/?#]|$)/;

export function tabResource(href: string): TabResource {
  const variable = variablePath.exec(href);

  if (variable) {
    const [, projectId = '', variableId = ''] = variable;

    return { kind: 'variable', projectId, variableId };
  }

  const draft = draftPath.exec(href);

  if (draft) {
    const [, projectId = '', draftId = ''] = draft;

    return { kind: 'draft', projectId, draftId };
  }

  const siteScreen = siteScreenPath.exec(href);

  if (siteScreen) {
    const [, projectId = '', partId = '', screen = ''] = siteScreen;

    return { kind: 'site', projectId, partId, screen };
  }

  const project = projectPath.exec(href);

  if (project) {
    const [, projectId = '', partId, pageId, site, screen, itemId] = project;

    if (screen === 'data') {
      return { kind: 'data', projectId, collectionId: itemId };
    }

    if (screen === 'plugins') {
      return {
        kind: 'plugins',
        projectId,
        // Uploading icons is part of the list. An open pack's name has a colon,
        // which an address may write in another way.
        pluginId:
          itemId === 'upload' ? undefined : itemId?.replace(/%3a/i, ':'),
      };
    }

    if (screen) {
      return { kind: 'screen', projectId, screen };
    }

    if (partId && pageId && pageId !== 'settings') {
      return { kind: 'page', projectId, partId, pageId };
    }

    if (partId && (site === 'domains' || site === 'redirects')) {
      return { kind: site, projectId, partId };
    }

    if (partId && site) {
      const releaseId =
        new URL(href, 'https://studio.invalid').searchParams.get('release') ??
        undefined;

      return { kind: 'releases', projectId, partId, releaseId };
    }

    return partId
      ? { kind: 'app', projectId, partId }
      : { kind: 'project', projectId };
  }

  const workspace = workspacePath.exec(href)?.[1];

  if (workspace) {
    return { kind: 'workspace', workspaceId: workspace };
  }

  return href.startsWith('/workspaces')
    ? { kind: 'workspaces' }
    : { kind: 'projects' };
}

/**
 * Identifies a resource, so two links to it count once. The Releases list
 * and each release are separate resources, as are the Data screen and each
 * collection, and the Plugins screen and each plugin; filters and an open item are not part of it.
 */
export function resourceKey(href: string) {
  return JSON.stringify(tabResource(href));
}

/** The project a tab shows a resource of, if any. */
export function tabProject(href: string) {
  const resource = tabResource(href);

  return 'projectId' in resource ? resource.projectId : undefined;
}

/** Studio paths that open in a Studio tab rather than a browser tab. */
export function isStudioPath(pathname: string) {
  return /^\/(projects|workspaces)(?:[/?#]|$)/.test(pathname);
}

export function tabHref(href: string) {
  const url = new URL(href, 'https://studio.invalid');

  if (url.searchParams.has('settings')) {
    for (const key of [
      'settings',
      'fromWorkspace',
      'settingsQuery',
      'workspace',
      'icon',
    ]) {
      url.searchParams.delete(key);
    }
  }

  for (const key of [
    'createProject',
    'creationStep',
    'createWorkspace',
    'panel',
    'start',
    'editor',
    'proposal',
  ]) {
    url.searchParams.delete(key);
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
