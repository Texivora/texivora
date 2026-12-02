import { z } from 'zod';

const text = z.string().max(10_000);
const fileName = z.string().regex(/^[\w-]{1,80}\.(jpg|png|webp)$/);
const files = z.array(fileName).max(6);

export const feedbackTypes = [
  'Bug',
  'Idea',
  'Design or text change',
  'Question',
  'Other',
] as const;

export const feedbackReport = z.object({
  // Made from the content, so sending the same feedback twice keeps one issue.
  id: z.string().regex(/^[0-9a-f]{64}$/),
  title: z.string().trim().min(1).max(200),
  type: z.enum(feedbackTypes),
  browser: z.string().max(500),
  screen: z.string().max(50),
  pages: z
    .array(
      z.object({
        path: z.string().startsWith('/').max(500),
        notes: text,
        files,
        pageImage: fileName.nullable(),
        annotations: z
          .array(z.object({ label: z.string().max(4000), note: text, files }))
          .max(50),
      }),
    )
    .min(1)
    .max(30),
});

export type FeedbackReport = z.output<typeof feedbackReport>;
