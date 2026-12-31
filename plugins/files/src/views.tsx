import { defineViews } from '@texivora/plugin-sdk-react';
import { files } from './index';
import { FileLinks } from './links';
import { FilesLoading } from './list';
import { FilesScreen } from './screen';

export const views = defineViews(files, {
  screen: FilesScreen,
  loading: FilesLoading,
  links: FileLinks,
});
