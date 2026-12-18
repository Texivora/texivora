import type { ItemEnvironment } from '@texivora/kernel';
import { onAccountCleared } from '../../../../lib/account';
import {
  readProjectSession,
  updateProjectSession,
} from '../../-utils/studio-session';

type Request = {
  projectId: string;
  resolve: () => void;
  reject: (error: Error) => void;
};
const requests: Request[] = [];
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function subscribeLiveEdit(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function pendingLiveEdit() {
  return requests[0];
}

/** Cancels on navigation or account changes, so queued writes never outlive their UI. */
export function finishLiveEdit(projectId: string, accepted: boolean) {
  const matching = requests.filter(
    (request) => request.projectId === projectId,
  );

  if (accepted && matching.length) {
    updateProjectSession(projectId, (session) => ({
      ...session,
      liveEditing: true,
    }));
  }

  for (const request of matching) {
    requests.splice(requests.indexOf(request), 1);

    if (accepted) {
      request.resolve();
    } else {
      request.reject(new Error('Live-data editing was cancelled.'));
    }
  }

  notify();
}

onAccountCleared(() => {
  for (const projectId of new Set(
    requests.map((request) => request.projectId),
  )) {
    finishLiveEdit(projectId, false);
  }
});

/** Runs each write only after this project's session has acknowledged live editing. */
export function withLiveEdit<Input, Output>(
  projectId: string,
  mutation: (input: Input) => Promise<Output>,
  environment: (input: Input) => ItemEnvironment,
) {
  return async (input: Input) => {
    if (
      environment(input) === 'live' &&
      !readProjectSession(projectId).liveEditing
    ) {
      await new Promise<void>((resolve, reject) => {
        requests.push({ projectId, resolve, reject });
        notify();
      });
    }

    return mutation(input);
  };
}
