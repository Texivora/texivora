import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { applicationIconShape, defaultAppearance } from '@texivora/kernel';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import { cn } from '@texivora/ui/lib/utils';
import { saveAppearance } from '../../../server/functions';
import { AppearanceSettingsLayout } from '../-settings/layout';
import { appearanceQueryOptions, iconShapeClasses } from '../-utils/appearance';

export const Route = createFileRoute('/_studio/settings/appearance')({
  component: AppearanceSettings,
});

const choices = [
  { value: 'circle', label: 'Circular', description: 'Default' },
  { value: 'rounded', label: 'Rounded square', description: 'Soft corners' },
  { value: 'square', label: 'Square', description: 'Straight corners' },
] as const;

export function AppearanceSettings() {
  const queryClient = useQueryClient();
  const { data = defaultAppearance } = useQuery(appearanceQueryOptions);
  const save = useMutation({
    mutationFn: saveAppearance,
    onMutate: () =>
      queryClient.cancelQueries({ queryKey: appearanceQueryOptions.queryKey }),
    onSuccess: (value) =>
      queryClient.setQueryData(appearanceQueryOptions.queryKey, value),
  });

  return (
    <AppearanceSettingsLayout>
      <section className='space-y-4' aria-labelledby='icon-shape-title'>
        <div className='space-y-1'>
          <h3 id='icon-shape-title' className='text-sm font-semibold'>
            Application icon shape
          </h3>
          <p
            id='icon-shape-description'
            className='text-sm text-muted-foreground'
          >
            Choose how application logos and initials look throughout Studio.
            Saved to your account across devices.
          </p>
        </div>
        <RadioGroup
          aria-labelledby='icon-shape-title'
          aria-describedby='icon-shape-description'
          value={data.iconShape}
          disabled={save.isPending}
          onValueChange={(value) => {
            save.mutate({
              data: { iconShape: applicationIconShape.parse(value) },
            });
          }}
          className='grid grid-cols-1 gap-3 sm:grid-cols-3'
        >
          {choices.map((choice) => (
            <RadioGroupItem
              key={choice.value}
              value={choice.value}
              aria-label={choice.label}
              className='flex flex-col items-center gap-4 rounded-xl border bg-card px-4 py-6 text-center data-[state=checked]:border-primary data-[state=checked]:ring-1 data-[state=checked]:ring-primary'
            >
              <span aria-hidden='true' className='flex items-center gap-2'>
                <span
                  className={cn(
                    'flex size-12 items-center justify-center border bg-primary/10 text-lg font-semibold text-primary',
                    iconShapeClasses[choice.value],
                  )}
                >
                  Aa
                </span>
                <span
                  className={cn(
                    'flex size-12 items-center justify-center border bg-background text-primary',
                    iconShapeClasses[choice.value],
                  )}
                >
                  <svg viewBox='0 0 24 24' className='size-8 fill-current'>
                    <path d='m12 3 9 16H3z' />
                  </svg>
                </span>
              </span>
              <span>
                <span className='block text-sm font-medium'>
                  {choice.label}
                </span>
                <span className='block text-xs text-muted-foreground'>
                  {choice.description}
                </span>
              </span>
            </RadioGroupItem>
          ))}
        </RadioGroup>
        <p role='status' className='text-sm text-muted-foreground'>
          {save.isPending
            ? 'Saving appearance…'
            : save.isSuccess
              ? 'Appearance saved.'
              : 'Changes save automatically.'}
        </p>
        {save.isError ? (
          <p role='alert' className='text-sm text-destructive'>
            Unable to save appearance. Please choose an option to try again.
          </p>
        ) : null}
      </section>
    </AppearanceSettingsLayout>
  );
}
