import { createFileRoute, redirect } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { applicationQueryOptions } from '../../../-utils/queries';
import { PluginCloseButton } from './-components/close-button';
import {
  PluginDetail,
  PluginDetailDescription,
  PluginDetailHeader,
  PluginDetailHeading,
  PluginDetailTitle,
} from './-components/detail';
import { UploadPack } from './-components/icon-packs/upload-pack';

/** Where the workspace's owner adds icons of their own, beside the plugins. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/plugins/upload',
)({
  loader: async ({ context, params: { projectId } }) => {
    const projects = await context.queryClient.ensureQueryData(
      applicationQueryOptions(),
    );
    const project = projects.find(({ id }) => id === projectId);

    if (
      !project ||
      !allowsActions(project.actions, 'workspace.manageProject')
    ) {
      throw redirect({
        to: '/projects/$projectId/plugins',
        params: { projectId },
        replace: true,
      });
    }
  },
  component: UploadIcons,
});

function UploadIcons() {
  return (
    <PluginDetail aria-label='Upload icons'>
      <PluginDetailHeader>
        <PluginDetailHeading>
          <PluginDetailTitle>Upload icons</PluginDetailTitle>
          <PluginDetailDescription>
            They become an icon pack that every project in this workspace can
            install.
          </PluginDetailDescription>
        </PluginDetailHeading>
        <PluginCloseButton />
      </PluginDetailHeader>
      <UploadPack />
    </PluginDetail>
  );
}
