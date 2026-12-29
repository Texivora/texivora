import { type CapabilityTransport, createClient } from '@texivora/plugin-sdk';
import { createContext, type ReactNode, use, useMemo } from 'react';
import { core } from './index';

const CoreContext = createContext<CapabilityTransport | null>(null);

/** Answers what plugins ask the core, for everything inside it. */
export function CoreProvider({
  answer,
  children,
}: {
  answer: CapabilityTransport;
  children: ReactNode;
}) {
  return <CoreContext value={answer}>{children}</CoreContext>;
}

/**
 * The queries and actions of the core, for the views of a plugin. Every app
 * answers them in its own way.
 */
export function useCore() {
  const answer = use(CoreContext);

  if (!answer) {
    throw new Error('Views of plugins need a CoreProvider around them.');
  }

  return useMemo(() => createClient(core, answer), [answer]);
}
