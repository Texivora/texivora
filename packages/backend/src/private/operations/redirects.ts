import { z } from 'zod';
import { Redirects } from '../../services/redirects';
import { define } from './define';

const appInput = z.object({ projectId: z.uuid(), partId: z.uuid() }).strict();
// The kernel schema validates both addresses, and says what is wrong.
const saveInput = appInput.extend({ source: z.string(), target: z.string() });
const removeInput = appInput.extend({ source: z.string() });

export const redirects = {
  list: define
    .member('site_redirects.list')
    .input(appInput)
    .run(({ projectId, partId }) =>
      Redirects.use((service) => service.listRedirects(projectId, partId)),
    ),
  save: define
    .member('site_redirect.save')
    .input(saveInput)
    .run(({ projectId, partId, ...redirect }) =>
      Redirects.use((service) =>
        service.saveRedirect(projectId, partId, redirect),
      ),
    ),
  remove: define
    .member('site_redirect.remove')
    .input(removeInput)
    .run(({ projectId, partId, source }) =>
      Redirects.use((service) =>
        service.removeRedirect(projectId, partId, source),
      ),
    ),
};
