import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applicationIconShape, defaultAppearance } from '@texivora/kernel';
import { FieldContent, FieldDescription } from '@texivora/ui/components/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  SettingsGroup,
  SettingsRow,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { cn } from '@texivora/ui/lib/utils';
import { saveAppearance } from '../../../server/functions';
import { appearanceQueryOptions, iconShapeClasses } from '../-utils/appearance';
import { AutosaveSetting } from './autosave';
import { CanvasViewSetting } from './canvas-view';
import { AppearanceSettingsLayout } from './layout';
import { LinkTargetSetting } from './link-target';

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
      <SettingsSection aria-labelledby='project-icons-title'>
        <SettingsTitle id='project-icons-title'>Project icons</SettingsTitle>
        <SettingsGroup>
          <SettingsRow>
            <FieldContent>
              <p id='icon-shape-title' className='text-sm font-medium'>
                Icon shape
              </p>
              <FieldDescription id='icon-shape-description'>
                Choose how project logos and initials appear throughout Studio.
                Saved to your account across devices.
              </FieldDescription>
            </FieldContent>
            <div className='space-y-3'>
              <Select
                value={data.iconShape}
                disabled={save.isPending}
                onValueChange={(value) => {
                  save.mutate({
                    data: { iconShape: applicationIconShape.parse(value) },
                  });
                }}
              >
                <SelectTrigger
                  aria-label='Icon shape'
                  aria-describedby='icon-shape-description'
                  className='w-full'
                >
                  <SelectValue>
                    <span className='flex items-center gap-2'>
                      {renderShapePreview(data.iconShape)}
                      {
                        choices.find(
                          (choice) => choice.value === data.iconShape,
                        )?.label
                      }
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {choices.map((choice) => (
                    <SelectItem
                      key={choice.value}
                      value={choice.value}
                      aria-label={choice.label}
                      aria-description={choice.description}
                      textValue={choice.label}
                      className='py-3'
                    >
                      {renderShapePreview(
                        choice.value,
                        'size-12 text-lg [&_svg]:size-8',
                      )}
                      <span className='flex flex-col'>
                        <span>{choice.label}</span>
                        <span
                          aria-hidden='true'
                          className='text-xs text-muted-foreground'
                        >
                          {choice.description}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <p role='status' className='text-sm text-muted-foreground'>
                {save.isPending
                  ? 'Saving appearance…'
                  : save.isSuccess
                    ? 'Appearance saved.'
                    : 'Changes save automatically.'}
              </p>
              {save.isError ? (
                <p role='alert' className='text-sm text-destructive'>
                  Unable to save appearance. Please choose an option to try
                  again.
                </p>
              ) : null}
            </div>
          </SettingsRow>
        </SettingsGroup>
      </SettingsSection>
      <SettingsSection aria-labelledby='saving-title'>
        <SettingsTitle id='saving-title'>Saving</SettingsTitle>
        <AutosaveSetting />
      </SettingsSection>
      <SettingsSection aria-labelledby='canvas-title'>
        <SettingsTitle id='canvas-title'>Canvas</SettingsTitle>
        <CanvasViewSetting
          id='appearance-canvas-view'
          value={data.canvasView}
          onSave={async (canvasView) => {
            const value = await saveAppearance({
              data: { canvasView: canvasView ?? 'page' },
            });
            queryClient.setQueryData(appearanceQueryOptions.queryKey, value);
          }}
        >
          The view pages open in. A workspace or project can choose its own.
        </CanvasViewSetting>
      </SettingsSection>
      <SettingsSection aria-labelledby='tabs-title'>
        <SettingsTitle id='tabs-title'>Tabs</SettingsTitle>
        <LinkTargetSetting
          id='appearance-link-target'
          value={data.linkTarget}
          onSave={async (linkTarget) => {
            const value = await saveAppearance({
              data: { linkTarget: linkTarget ?? 'current' },
            });
            queryClient.setQueryData(appearanceQueryOptions.queryKey, value);
          }}
        >
          The tab a click on a link opens in. Ctrl, Cmd or middle click always
          opens a new tab, and something open in a tab already goes to that tab.
          A workspace or project can choose its own.
        </LinkTargetSetting>
      </SettingsSection>
    </AppearanceSettingsLayout>
  );
}

function renderShapePreview(
  shape: (typeof choices)[number]['value'],
  className?: string,
) {
  return (
    <span aria-hidden='true' className='flex shrink-0 items-center gap-1.5'>
      <span
        className={cn(
          'flex size-6 items-center justify-center border bg-primary/10 text-xs font-semibold text-primary',
          iconShapeClasses[shape],
          className,
        )}
      >
        Aa
      </span>
      <span
        className={cn(
          'flex size-6 items-center justify-center border bg-background text-primary',
          iconShapeClasses[shape],
          className,
        )}
      >
        <svg viewBox='0 0 24 24' className='size-4 fill-current'>
          <path d='m12 3 9 16H3z' />
        </svg>
      </span>
    </span>
  );
}
