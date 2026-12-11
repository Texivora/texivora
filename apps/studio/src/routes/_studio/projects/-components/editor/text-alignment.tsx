import { pageAppearance } from '@texivora/kernel';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
} from 'lucide-react';
import type { z } from 'zod';
import { type ChoiceOption, Choices } from './choices';

type TextAlign = NonNullable<z.infer<typeof pageAppearance.shape.textAlign>>;
type VerticalAlign = NonNullable<
  z.infer<typeof pageAppearance.shape.verticalAlign>
>;

const horizontal: ChoiceOption<TextAlign>[] = [
  { value: 'left', label: 'Align text left', icon: AlignLeft },
  { value: 'center', label: 'Center text', icon: AlignCenter },
  { value: 'right', label: 'Align text right', icon: AlignRight },
  { value: 'justify', label: 'Justify text', icon: AlignJustify },
];

const vertical: ChoiceOption<VerticalAlign>[] = [
  { value: 'top', label: 'Text at top', icon: AlignVerticalJustifyStart },
  {
    value: 'middle',
    label: 'Text in middle',
    icon: AlignVerticalJustifyCenter,
  },
  { value: 'bottom', label: 'Text at bottom', icon: AlignVerticalJustifyEnd },
];

/**
 * Where text sits in its own box: left to right, and, for text elements,
 * top to bottom.
 */
export function TextAlignment({
  textAlign = 'left',
  verticalAlign,
  onChange,
}: {
  textAlign: TextAlign | undefined;
  /** Undefined for elements whose text cannot move vertically. */
  verticalAlign?: VerticalAlign | undefined;
  onChange: (value: {
    textAlign?: TextAlign;
    verticalAlign?: VerticalAlign;
  }) => void;
}) {
  return (
    <div className='flex flex-wrap gap-1'>
      <Choices
        label='Text alignment'
        options={horizontal}
        value={textAlign}
        onChange={(value) => onChange({ textAlign: value })}
      />
      {verticalAlign && (
        <Choices
          label='Vertical text alignment'
          options={vertical}
          value={verticalAlign}
          onChange={(value) => onChange({ verticalAlign: value })}
        />
      )}
    </div>
  );
}
