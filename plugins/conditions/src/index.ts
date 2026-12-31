import { defineFeaturePlugin } from '@texivora/define-plugin';
import { editor, valueSourceProps } from '@texivora/editor-plugin';
import { newDraft, savedDraft } from './draft';
import { conditionSettings, decide, givenInputs } from './rules';

/** Values that depend on others, such as a picture only if there is one. */
export const conditions = defineFeaturePlugin({
  name: 'Conditions',
  about: {
    description: 'Decides what an element shows with rules about your data.',
  },
  uses: { editor },
  components: { builder: { props: valueSourceProps } },
  contributes: ({ editor }, own) => [
    editor.values.add({
      key: 'conditions',
      label: 'Conditions',
      description:
        'The first rule that is true decides what shows. Each looks at other values.',
      settings: conditionSettings,
      give: ({ settings, read }) =>
        decide(conditionSettings.parse(settings), read),
      passes: givenInputs,
      start: (current) => savedDraft(newDraft(current)),
      view: own.builder,
    }),
  ],
});
