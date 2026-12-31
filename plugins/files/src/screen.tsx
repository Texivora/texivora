import type { ScreenProps } from '@texivora/tabs-plugin';
import { FileList } from './list';
import { FileView } from './open-file';

/** The files of a project, or the one that is open. The address has which. */
export function FilesScreen({
  projectId,
  site,
  opened,
  onOpen,
  addressOf,
}: ScreenProps) {
  const [id, version] = opened?.split('/') ?? [];

  return id ? (
    <FileView
      // Another file has nothing of this one.
      key={id}
      projectId={projectId}
      site={site}
      id={id}
      version={version}
      onOpen={onOpen}
      addressOf={addressOf}
    />
  ) : (
    <FileList projectId={projectId} site={site} addressOf={addressOf} />
  );
}
