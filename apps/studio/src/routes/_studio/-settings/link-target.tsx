import { useMutation } from '@tanstack/react-query';
import { type LinkTarget, linkTarget } from '@texivora/kernel';
import {
  FieldContent,
  FieldDescription,
  FieldLabel,
} from '@texivora/ui/components/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
import type { ReactNode } from 'react';

const targetLabels: Record<LinkTarget, string> = {
  current: 'Current tab',
  new: 'New tab',
};

// A Select value cannot be empty, so "inherit" stands for no choice of its own.
const inherit = 'inherit';

/**
 * Chooses the Studio tab links open in. With `inheritLabel`, it can also
 * defer to the level above, which saves null.
 */
export function LinkTargetSetting({
  id,
  value,
  inheritLabel,
  onSave,
  children,
}: {
  id: string;
  value: LinkTarget | null;
  /** Offers inheriting the default from the level above, under this name. */
  inheritLabel?: string;
  /** Describes what the setting applies to. */
  children?: ReactNode;
  onSave: (value: LinkTarget | null) => Promise<unknown>;
}) {
  const save = useMutation({ mutationFn: onSave });

  return (
    <SettingsGroup>
      <SettingsRow>
        <FieldContent>
          <FieldLabel htmlFor={id}>Open links in</FieldLabel>
          <FieldDescription>{children}</FieldDescription>
        </FieldContent>
        <div className='space-y-2'>
          <Select
            value={value ?? inherit}
            disabled={save.isPending}
            onValueChange={(next) =>
              save.mutate(next === inherit ? null : linkTarget.parse(next))
            }
          >
            <SelectTrigger
              id={id}
              aria-label='Open links in'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {inheritLabel && (
                <SelectItem value={inherit}>{inheritLabel}</SelectItem>
              )}
              {linkTarget.options.map((option) => (
                <SelectItem key={option} value={option}>
                  {targetLabels[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {save.isError && (
            <p role='alert' className='text-sm text-destructive'>
              Unable to save where links open. Choose it again to retry.
            </p>
          )}
        </div>
      </SettingsRow>
    </SettingsGroup>
  );
}
