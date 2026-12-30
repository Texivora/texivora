import {
  applicationIconSource,
  applicationInput,
  monogramColor,
} from '@texivora/kernel';
import { z } from 'zod';
import { Applications } from '../../services/applications';
import { define } from './define';
import { searchQuery } from './input';

const searchInput = z.object({
  query: searchQuery,
  workspace: z.uuid().optional(),
});
const limitsInput = z.strictObject({ projectId: z.uuid() });
const saveInput = z.object({
  id: z.string().optional(),
  workspaceId: z.string(),
  value: applicationInput,
});
const setIconSourceInput = z.object({
  id: z.string().min(1),
  source: applicationIconSource,
});
const setMonogramInput = z.object({
  id: z.string().min(1),
  color: monogramColor,
});

export const applications = {
  list: define
    .member('applications.list')
    .run(() => Applications.use((service) => service.listApplications())),
  search: define
    .member('applications.list')
    .input(searchInput)
    .run(({ query, workspace }) =>
      Applications.use((service) =>
        service.searchManagedApplications(query, workspace),
      ),
    ),
  /** What the person can't do to one thing in a project. */
  limits: define
    .member('application.limits')
    .input(limitsInput)
    .run(({ projectId }) =>
      Applications.use((service) => service.listLimits(projectId)),
    ),
  save: define
    .member('application.save')
    .input(saveInput)
    .run(({ id, workspaceId, value }) =>
      Applications.use((service) =>
        service.saveApplication(workspaceId, value, id),
      ),
    ),
  setIconSource: define
    .member('application_icon.select')
    .input(setIconSourceInput)
    .run(({ id, source }) =>
      Applications.use((service) =>
        service.setApplicationIconSource(id, source),
      ),
    ),
  setMonogram: define
    .member('application_icon.select')
    .input(setMonogramInput)
    .run(({ id, color }) =>
      Applications.use((service) => service.setApplicationMonogram(id, color)),
    ),
};
