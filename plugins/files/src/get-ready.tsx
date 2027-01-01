import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { useEffect } from 'react';
import { files, type OpenFileProps, type ProjectFile } from './index';
import { useContent } from './use-project-files';
import { takesType } from './utils';

/** More than this is not loaded for someone who may only pass by. */
const largest = 5 * 1024 * 1024;

/** Which plugins can show a file of this type. The first one opens it. */
export function useOpeners(contentType: string) {
  return useContributions(files, 'openers').filter(({ value }) =>
    takesType(value.contentTypes, contentType),
  );
}

/** Loads a file and what shows it, before someone opens it. */
export function GetReady({
  projectId,
  file: { id, name, contentType, content, size },
}: {
  projectId: string;
  file: ProjectFile;
}) {
  const [opener] = useOpeners(contentType);
  const load = useContent(projectId, content);
  const isWanted = opener !== undefined && size <= largest;

  useEffect(() => {
    if (isWanted) {
      // Where it is opened says why that is not possible.
      load().catch(() => undefined);
    }
  }, [isWanted, load]);

  return opener?.value.ready ? (
    <PluginView
      plugin={opener.plugin}
      view={opener.value.ready}
      props={
        {
          projectId,
          file: { id, name, contentType, content },
          load,
        } satisfies OpenFileProps
      }
    />
  ) : null;
}
