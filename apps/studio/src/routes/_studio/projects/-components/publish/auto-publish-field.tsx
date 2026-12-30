import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { Switch } from '@texivora/ui/components/switch';
import type { ComponentProps } from 'react';

/** The auto publish switch with its label and description. */
export function AutoPublishField({
  id = 'auto-publish',
  'aria-describedby': describedBy = 'auto-publish-description',
  ...props
}: ComponentProps<typeof Switch>) {
  return (
    <ActionRow isSmall>
      <ActionRowTitle controlId={id}>Auto publish</ActionRowTitle>
      <ActionRowAction>
        <Switch id={id} aria-describedby={describedBy} {...props} />
      </ActionRowAction>
      <ActionRowDescription>
        <span id={describedBy}>
          Each time you save by hand, except while autosaved changes wait to be
          published
        </span>
      </ActionRowDescription>
    </ActionRow>
  );
}
