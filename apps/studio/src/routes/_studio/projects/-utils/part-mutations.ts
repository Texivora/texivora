import { mutationOptions } from '@tanstack/react-query';
import {
  addPart,
  archivePart,
  copyPart,
  renamePart,
  restorePart,
} from '../../../../server/functions';
import { applicationQueryOptions } from '../../-utils/queries';

/** Part changes refresh the project list, which carries each project's parts. */
const applicationsKey = applicationQueryOptions().queryKey;

export function addPartMutationOptions() {
  return mutationOptions({
    mutationFn: addPart,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({ queryKey: applicationsKey }),
  });
}

export function copyPartMutationOptions() {
  return mutationOptions({
    mutationFn: copyPart,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({ queryKey: applicationsKey }),
  });
}

export function archivePartMutationOptions() {
  return mutationOptions({
    mutationFn: archivePart,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({ queryKey: applicationsKey }),
  });
}

export function restorePartMutationOptions() {
  return mutationOptions({
    mutationFn: restorePart,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({ queryKey: applicationsKey }),
  });
}

export function renamePartMutationOptions() {
  return mutationOptions({
    mutationFn: renamePart,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({ queryKey: applicationsKey }),
  });
}
