import type { TextTemplate } from '@texivora/kernel';
import { Textarea } from '@texivora/ui/components/textarea';
import { useState } from 'react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { readTemplate, writeTemplate } from '../../../-utils/text-template';
import { ValueDisplayInput } from './display';
import { ValueSelect } from './value-select';

/** Literal words and named values, stored as references instead of names. */
export function LinkedTextInput({
  value,
  onChange,
}: {
  value: TextTemplate | undefined;
  onChange: (value: TextTemplate | undefined) => void;
}) {
  const variables = useLinkableVariables();
  const formatted = writeTemplate(value ?? [], variables);
  const [draft, setDraft] = useState({ base: formatted, text: formatted });

  if (draft.base !== formatted) {
    setDraft({ base: formatted, text: formatted });
  }

  const parsed = readTemplate(draft.text, variables, value);

  function change(text: string) {
    const next = readTemplate(text, variables, value);
    setDraft({
      base: next.error
        ? formatted
        : writeTemplate(next.template ?? [], variables),
      text,
    });

    if (!next.error) {
      onChange(next.template);
    }
  }

  return (
    <div className='grid min-w-0 gap-2'>
      <Textarea
        aria-label='Linked text'
        maxLength={2000}
        placeholder='Words and {variable.column} values'
        value={draft.text}
        onChange={(event) => change(event.target.value)}
      />
      {parsed.error && (
        <p role='alert' className='text-xs text-destructive'>
          {parsed.error}
        </p>
      )}
      <ValueSelect
        label='Insert value'
        onChange={(link) => {
          if (link) {
            change(`${draft.text}${writeTemplate([link], variables)}`);
          }
        }}
      />
      {value?.map(
        (part, index) =>
          typeof part !== 'string' && (
            <details
              key={`${part.variable}/${part.column}/${index}`}
              className='rounded border p-2 text-xs'
            >
              <summary className='cursor-pointer'>
                {writeTemplate([part], variables)} display
              </summary>
              <ValueDisplayInput
                value={part.display}
                onChange={(display) =>
                  onChange(
                    value.map((item, at) =>
                      at === index ? { ...part, display } : item,
                    ),
                  )
                }
              />
            </details>
          ),
      )}
    </div>
  );
}
