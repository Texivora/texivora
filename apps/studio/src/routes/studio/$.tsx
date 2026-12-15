import { createFileRoute, redirect } from '@tanstack/react-router';
import { legacyStudioPath } from '../../lib/legacy-path';

export const Route = createFileRoute('/studio/$')({
  beforeLoad: ({ params, location }) => {
    throw redirect({
      href: `${legacyStudioPath(params._splat)}${location.searchStr}`,
    });
  },
});
