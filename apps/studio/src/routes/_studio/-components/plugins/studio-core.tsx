import { refreshInput, type versions } from '@texivora/core-plugin';
import { CoreProvider } from '@texivora/core-plugin/react';
import {
  type CapabilityTransport,
  UnknownCapabilityError,
} from '@texivora/plugin-sdk';
import { type ReactNode, useCallback } from 'react';
import type { z } from 'zod';
import { fetchDeployedVersion, studioVersion } from '../../../../lib/version';
import { hasUnsavedForms } from '../../-hooks/unsaved-form';
import { draftKeys } from '../../-utils/studio-session';
import { flushAutosave } from '../../projects/-components/editor/autosave';
import { useStudioTabs } from '../tabs/state';

async function readVersions() {
  const { version, notes, earlier } = await fetchDeployedVersion();

  return {
    name: 'Studio',
    running: studioVersion,
    newest: version,
    notes,
    earlier,
  } satisfies z.infer<typeof versions>;
}

/** Answers what plugins ask the core about Studio. */
export function StudioCore({ children }: { children: ReactNode }) {
  const { reload } = useStudioTabs();
  const answer = useCallback<CapabilityTransport>(
    async ({ kind, name, input }) => {
      switch (`${kind} ${name}`) {
        case 'query versions':
          return readVersions();

        case 'action refresh': {
          const { evenUnsaved } = refreshInput.parse(input);
          await flushAutosave();

          if (hasUnsavedForms() && !evenUnsaved) {
            return 'lost';
          }

          if (draftKeys().length > 0 && !evenUnsaved) {
            return 'kept';
          }

          reload();

          return 'refreshing';
        }

        default:
          throw new UnknownCapabilityError();
      }
    },
    [reload],
  );

  return <CoreProvider answer={answer}>{children}</CoreProvider>;
}
