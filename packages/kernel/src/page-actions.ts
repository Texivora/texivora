import { z } from 'zod';

/** What names an element of a page. */
export const nodeId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);

const emailAddress = z
  .string()
  .trim()
  .max(320)
  .regex(/^[^\s@<>"]+@[^\s@<>"]+$/, 'Enter an email address.');
const phoneNumber = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9 ()*#.-]{0,39}$/, 'Enter a telephone number.');

/** An https or http address. */
export const webUrl = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((value) => {
    try {
      return ['https:', 'http:'].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, 'Use an https or http link.');

/** What clicking an element does, as an intent each target translates. */
export const pageAction = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('navigate'),
      pageId: z.uuid(),
      /**
       * Which item's page, for a page made for each item. Data fills it in
       * as the page is drawn, from the row the element shows.
       */
      item: z.string().min(1).max(64).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal('openUrl'),
      url: webUrl,
    })
    .strict(),
  z
    .object({
      type: z.literal('email'),
      address: emailAddress,
      subject: z.string().max(200).optional(),
    })
    .strict(),
  z.object({ type: z.literal('call'), phone: phoneNumber }).strict(),
  z.object({ type: z.literal('scrollTo'), nodeId }).strict(),
  z
    .object({
      type: z.literal('plugin'),
      /** The plugin, and the name it has for the action. */
      plugin: z.uuid(),
      action: z.string().regex(/^[a-z][a-z0-9]{0,39}$/i),
    })
    .strict(),
]);

export type PageAction = z.infer<typeof pageAction>;

/** The address of what opens outside the project, if the action does that. */
export function outsideAddress(action: PageAction) {
  switch (action.type) {
    case 'openUrl':
      return action.url;
    case 'email':
      return `mailto:${action.address}${action.subject ? `?subject=${encodeURIComponent(action.subject)}` : ''}`;
    case 'call':
      return `tel:${action.phone}`;
    default:
      return undefined;
  }
}
