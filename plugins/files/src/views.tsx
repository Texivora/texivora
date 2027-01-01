import { defineViews } from '@texivora/plugin-sdk-react';
import type { ScreenLoadingProps } from '@texivora/tabs-plugin';
import { files } from './index';
import { FileLinks } from './links';
import { FilesLoading, FilesLoadingActions } from './list';
import { FileLoadingContent, FileLoadingHeader } from './open-file';
import { FilesScreen } from './screen';

function Loading({ opened, addressOf }: ScreenLoadingProps) {
  const [id, version] = opened?.split('/') ?? [];

  return id ? (
    <FileLoadingContent newest={version ? addressOf(id) : undefined} />
  ) : (
    <FilesLoading />
  );
}

function LoadingActions({ opened, addressOf }: ScreenLoadingProps) {
  const [id, version] = opened?.split('/') ?? [];

  return id ? (
    <FileLoadingHeader list={addressOf()} isOlder={Boolean(version)} />
  ) : (
    <FilesLoadingActions />
  );
}

export const views = defineViews(files, {
  screen: FilesScreen,
  loading: Loading,
  loadingActions: LoadingActions,
  links: FileLinks,
});
