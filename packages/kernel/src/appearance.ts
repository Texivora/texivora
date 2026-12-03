import { z } from 'zod';

export const applicationIconShape = z.enum(['circle', 'rounded', 'square']);
export const appearanceInput = z.object({
  iconShape: applicationIconShape,
});
export const defaultAppearance = { iconShape: 'circle' } as const;
