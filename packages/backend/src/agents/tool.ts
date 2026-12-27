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

/** A picture as agents see it, after what `answer` says about it. */
export function picture({ type, data }: { type: string; data: string }) {
  return { type: 'image' as const, data, mimeType: type };
}

/** Says what is wrong with a call, so the agent can make a better one. */
export function refuse(message: string) {
  return { isError: true, content: [{ type: 'text' as const, text: message }] };
}
