import { defineViews } from '@texivora/plugin-sdk-react';
import { Builder } from './builder';
import { conditions } from './index';

export const views = defineViews(conditions, { builder: Builder });
