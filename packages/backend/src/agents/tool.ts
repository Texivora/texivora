import type { AgentAccess } from '@texivora/kernel';
import { z } from 'zod';

export const projectInput = z.strictObject({
  projectId: z.uuid().describe('The project’s ID, from list_projects.'),
});

export const draftInput = projectInput.extend({
  draftId: z.uuid().describe('The draft’s ID, from create_app or edit_app.'),
});

/** Only reads what is in Texivora. */
export const readOnly = { readOnlyHint: true, openWorldHint: false };

/** Writes only what the person has to accept first. */
export const writes = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};

/** A tool’s answer, which agents read as text: data, then any longer text. */
export function answer(value: unknown, ...texts: string[]) {
  return {
    content: [JSON.stringify(value), ...texts].map((text) => ({
      type: 'text' as const,
      text,
    })),
  };
}

const whenDone: Record<AgentAccess, string> = {
  draft:
    'Give the person the address in reviewAt. They decide what is saved, and apply_draft is refused.',
  ask: 'Give the person the address in reviewAt. Only if they asked you to save it yourself, call apply_draft instead.',
  direct:
    'The person lets you save your work, so call apply_draft. Then tell them what you saved and what waits for them at the address in reviewAt.',
};

/** A new draft, with what becomes of it once the agent is done. */
export function startedDraft({
  access,
  ...draft
}: {
  access: AgentAccess;
  reviewAt: string;
}) {
  return answer({ ...draft, whenDone: whenDone[access] });
}

/** Says whether something only left the draft, or is deleted later. */
export function removed({ isDeleted }: { isDeleted: boolean }) {
  return answer({
    removed: isDeleted
      ? 'It is deleted once the person accepts that. undo_change takes it back.'
      : 'It is no longer in the draft.',
  });
}

/** A picture as agents see it, after what `answer` says about it. */
export function picture({ type, data }: { type: string; data: string }) {
  return { type: 'image' as const, data, mimeType: type };
}

/** Says what is wrong with a call, so the agent can make a better one. */
export function refuse(message: string) {
  return { isError: true, content: [{ type: 'text' as const, text: message }] };
}
