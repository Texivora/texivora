import { pluginFiles } from 'virtual:plugin-files';

/**
 * The Worker's bindings. The dev server's asset binding does not find the
 * plugins' files, so there they are read from its own modules.
 */
export function studioEnvironment(environment: Env) {
  if (!pluginFiles) {
    return environment;
  }

  const files = pluginFiles;

  return {
    ...environment,
    ASSETS: {
      async fetch(input: RequestInfo | URL) {
        const address = input instanceof Request ? input.url : input;
        const read = files[new URL(address).pathname];

        return read
          ? new Response(await read())
          : new Response(null, { status: 404 });
      },
    },
  };
}
