import { defineViews } from '@texivora/plugin-sdk-react';
import { notificationList } from './index';
import { Notifications } from './list';

export const views = defineViews(notificationList, { bell: Notifications });
