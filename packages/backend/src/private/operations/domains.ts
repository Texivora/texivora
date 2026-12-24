import { z } from 'zod';
import { Domains } from '../../services/domains';
import { define } from './define';

const appInput = z.object({ projectId: z.uuid(), partId: z.uuid() }).strict();
// The kernel schema validates the domain.
const addInput = appInput.extend({ domain: z.string() });
const domainInput = z
  .object({ projectId: z.uuid(), domainId: z.uuid() })
  .strict();

export const domains = {
  list: define
    .member('site_domains.list')
    .input(appInput)
    .run(({ projectId, partId }) =>
      Domains.use((service) => service.listDomains(projectId, partId)),
    ),
  add: define
    .member('site_domain.add')
    .input(addInput)
    .run(({ projectId, partId, domain }) =>
      Domains.use((service) => service.addDomain(projectId, partId, domain)),
    ),
  check: define
    .member('site_domain.check')
    .input(domainInput)
    .run(({ projectId, domainId }) =>
      Domains.use((service) => service.checkDomain(projectId, domainId)),
    ),
  remove: define
    .member('site_domain.remove')
    .input(domainInput)
    .run(({ projectId, domainId }) =>
      Domains.use((service) => service.removeDomain(projectId, domainId)),
    ),
};
