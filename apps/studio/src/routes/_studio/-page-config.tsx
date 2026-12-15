import { createResourceConfig } from './-layout';
import { projectsConfig } from './projects/-utils/routing/config';
import { workspacesConfig } from './workspaces/-utils/routing/config';

export const resourcePageConfig = createResourceConfig({
  ...workspacesConfig,
  ...projectsConfig,
});

export const renderPage = resourcePageConfig.createRenderer({
  params: {
    include: {
      keys: true,
    },
  },
  render: ({ getComponentForPath, params, path }) => {
    const getComponent = getComponentForPath(path);

    return getComponent()[params.componentKey];
  },
  factory: {
    render: (_, { context }) => {
      return () => <context.Component componentKey={context.componentKey} />;
    },
  },
});
