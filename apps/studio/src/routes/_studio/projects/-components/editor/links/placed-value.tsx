import {
  ActionRow,
  ActionRowAction,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import type { ReactNode } from 'react';
import {
  currentValue,
  placedValue,
  placeFields,
  type ValuePlace,
  withPlacedValue,
} from '../../../-utils/element-places';
import { useInspector } from '../inspector-context';
import { ElementValue } from './element-value';

/** A row with what gives the image of an element, or decides that it shows. */
export function PlacedValueRow({
  place,
  title,
  canUnlink = true,
  children,
}: {
  place: Exclude<ValuePlace, 'text'>;
  title: string;
  canUnlink?: boolean;
  /** What it is without that. */
  children: ReactNode;
}) {
  const { node, disabled, onChange } = useInspector();

  return (
    <ActionRow isSmall>
      <ActionRowTitle>{title}</ActionRowTitle>
      <ActionRowAction>
        <ElementValue
          field={placeFields[place]}
          place={place}
          link={placedValue(node, place)}
          current={currentValue(node, place)}
          isDisabled={disabled}
          canUnlink={canUnlink}
          onChange={(value) => onChange(withPlacedValue(node, place, value))}
        >
          <span className='text-xs text-muted-foreground'>{children}</span>
        </ElementValue>
      </ActionRowAction>
    </ActionRow>
  );
}
