import { defineViews } from '@texivora/plugin-sdk-react';
import { updates } from './index';
import { UpdateNotice } from './notice';
import { Version } from './version';

export const views = defineViews(updates, {
  version: Version,
  notice: UpdateNotice,
});
