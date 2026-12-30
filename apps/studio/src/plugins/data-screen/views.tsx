import { defineViews } from '@texivora/plugin-sdk-react';
import { lazy } from 'react';
import { useBackendPart } from '../../routes/_studio/projects/-hooks/backend-part';
import { DataEnvironmentMenu } from '../../routes/_studio/projects/$projectId/data/-components/development-data';
import { DataSkeleton } from '../../routes/_studio/projects/$projectId/data/-components/skeletons';
import { Collections } from './collections';
import { dataScreen } from './index';

function LoadingActions() {
  return useBackendPart() && <DataEnvironmentMenu disabled />;
}

export const views = defineViews(dataScreen, {
  screen: lazy(() => import('./screen')),
  loading: DataSkeleton,
  loadingActions: LoadingActions,
  collections: Collections,
});
