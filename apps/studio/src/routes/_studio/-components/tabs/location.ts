export function tabIdentity(pathname: string) {
  const project = /^\/projects\/([0-9a-f-]{36})(?:\/|$)/.exec(pathname)?.[1];
  const workspace = /^\/workspaces\/([0-9a-f-]{36})(?:\/|$)/.exec(
    pathname,
  )?.[1];

  return project
    ? { key: `project:${project}`, projectId: project }
    : workspace
      ? { key: `workspace:${workspace}`, workspaceId: workspace }
      : { key: pathname.split('/settings')[0] || '/projects' };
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
    'type',
    'editor',
    'confirmType',
  ]) {
    url.searchParams.delete(key);
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
