import { editor } from '@texivora/editor-plugin';
import type { ProjectAction } from '@texivora/kernel';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { useOpenProject } from '../../-hooks/project-access';

/** What shows a page, or an element of one. */
export const viewAction: ProjectAction = 'workspace.viewProject';

type Placeholder = 'pageControls' | 'pageMarks';

/** What plugins add about a page, for the workspace's owner only. */
function PagePlaceholder({
  name,
  pageId,
}: {
  name: Placeholder;
  pageId: string;
}) {
  const project = useOpenProject();
  const contributions = useContributions(editor, name);

  return (
    project?.isOwner &&
    contributions.map(({ id, plugin, value }) => (
      <PluginView
        key={id}
        plugin={plugin}
        view={value.view}
        props={{ projectId: project.id, pageId, viewAction }}
      />
    ))
  );
}

/** What the owner decides about a whole page. */
export function PageControls({ pageId }: { pageId: string }) {
  return <PagePlaceholder name='pageControls' pageId={pageId} />;
}

/** What they decided, beside the name of the page. */
export function PageMarks({ pageId }: { pageId: string }) {
  return <PagePlaceholder name='pageMarks' pageId={pageId} />;
}
