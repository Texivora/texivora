import { z } from 'zod';
import { Fonts } from '../../services/fonts';
import { define } from './define';

export const fonts = {
  list: define
    .member('project_fonts.list')
    .input(z.object({ projectId: z.uuid() }).strict())
    .run(({ projectId }) =>
      Fonts.use((service) => service.listFonts(projectId)),
    ),
};
