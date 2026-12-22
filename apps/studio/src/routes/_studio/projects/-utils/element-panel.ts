import { z } from 'zod';

/** The panel open beside the selected element's action bar. */
export const elementPanel = z.enum([
  'value',
  'image',
  'description',
  'descriptionFormat',
  'props',
  'data',
  'states',
]);

export type ElementPanel = z.infer<typeof elementPanel>;
