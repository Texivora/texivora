import { Stack } from '@texivora/base-ui-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
import { z } from 'zod';

/** Decides the place, as nobody can ask for one. */
const label = z.string().trim().min(1).max(40);
const labelled = z.strictObject({ label, view: view() });

/** What someone sees when nothing is open. It only has places for others. */
export const home = defineFeaturePlugin({
  name: 'Home',
  about: {
    description: 'The screen that Studio opens with.',
  },
  uses: { stack: Stack },
  components: { screen: {} },
  placeholders: {
    header: {
      label: 'Top of the home screen',
      accepts: labelled,
    },
    cards: { label: 'What to start with', accepts: labelled },
    sections: { label: 'Below the cards', accepts: labelled },
  },
});
