import { createFileRoute, notFound } from '@tanstack/react-router';
import { pluginCategory } from '../../../../-utils/plugins';

/** The parent Plugins pane presents the selected category in its catalog. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/plugins/categories/$category/',
)({
  loader: ({ params }) => {
    if (!pluginCategory.safeParse(params.category).success) {
      throw notFound();
    }
  },
  component: () => null,
});
