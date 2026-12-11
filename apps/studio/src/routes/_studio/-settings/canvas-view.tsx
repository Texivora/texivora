import { useMutation } from '@tanstack/react-query';
import { type CanvasView, canvasView } from '@texivora/kernel';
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

const viewLabels: Record<CanvasView, string> = {
  page: 'Page',
  overview: 'Overview',
  split: 'Split view',
};

// A Select value cannot be empty, so "inherit" stands for no choice of its own.
const inherit = 'inherit';

/**
 * Chooses the canvas view pages open in. With `inheritLabel`, it can also
 * defer to the level above, which saves null.
 */
export function CanvasViewSetting({
  id,
  value,
  description,
  inheritLabel,
  onSave,
}: {
  id: string;
  value: CanvasView | null;
  description: string;
  inheritLabel?: string;
  onSave: (value: CanvasView | null) => Promise<unknown>;
}) {
  const save = useMutation({ mutationFn: onSave });

  return (
    <SettingsGroup>
      <SettingsRow>
        <FieldContent>
          <FieldLabel htmlFor={id}>Default canvas view</FieldLabel>
          <FieldDescription>{description}</FieldDescription>
        </FieldContent>
        <div className='space-y-2'>
          <Select
            value={value ?? inherit}
            disabled={save.isPending}
            onValueChange={(next) =>
              save.mutate(next === inherit ? null : canvasView.parse(next))
            }
          >
            <SelectTrigger
              id={id}
              aria-label='Default canvas view'
              className='w-full'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {inheritLabel && (
                <SelectItem value={inherit}>{inheritLabel}</SelectItem>
              )}
              {canvasView.options.map((option) => (
                <SelectItem key={option} value={option}>
                  {viewLabels[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {save.isError && (
            <p role='alert' className='text-sm text-destructive'>
              Unable to save the default view. Choose it again to retry.
            </p>
          )}
        </div>
      </SettingsRow>
    </SettingsGroup>
  );
}
