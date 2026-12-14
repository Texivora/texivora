import { useForm } from '@tanstack/react-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  type ProjectTheme,
  pageFontFamily,
  pageFontWeight,
  projectTheme,
  randomizeTheme,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  ColorInput,
  ColorInputContent,
  ColorInputSwatch,
  ColorInputTitle,
  ColorInputTrigger,
} from '@texivora/ui/components/color-input';
import { ColorPicker01 } from '@texivora/ui/components/color-picker/color-picker-01';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Spinner } from '@texivora/ui/components/spinner';
import { ArrowDown, ArrowUp, Plus, Save, Shuffle, Trash2 } from 'lucide-react';
import { type getTheme, saveTheme } from '../../../../../server/functions';
import { useStudioTabs } from '../../../-components/tabs/state';
import { notify } from '../../../-utils/notify';
import type { ThemeDraft } from '../../../-utils/studio-session';
import { inputNumber } from '../../-utils/number-input';
import { releasesKey } from '../../-utils/releases';
import {
  newTokenId,
  themeQueryOptions,
  uniqueTokenName,
  useProjectTheme,
} from '../../-utils/theme';
import { NumberInput } from '../editor/number-input';
import { ThemePreview } from './preview';
import {
  TokenAction,
  TokenActions,
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionHeader,
  TokenSectionTitle,
} from './token-section';

type SavedTheme = Awaited<ReturnType<typeof getTheme>>;
type ThemeFormApi = ReturnType<typeof useThemeForm>['form'];
type ColorField = 'light' | 'dark';

const colorSchemes = {
  light: 'Light',
  dark: 'Dark',
  system: "Match the visitor's device",
} as const satisfies Record<ProjectTheme['colorScheme'], string>;

/** The project's theme, editable by its owners and read-only for others. */
export function ThemeEditor({
  projectId,
  canManage,
}: {
  projectId: string;
  canManage: boolean;
}) {
  const { saved, draft } = useProjectTheme(projectId);

  if (saved.isPending) {
    return (
      <p className='flex items-center gap-2 p-6 text-sm text-muted-foreground'>
        <Spinner /> Loading the theme
      </p>
    );
  }

  if (saved.isError) {
    return (
      <div role='alert' className='space-y-2 p-6 text-sm'>
        <p>Unable to load the theme.</p>
        <Button
          size='sm'
          variant='outline'
          className='cursor-pointer'
          onClick={() => void saved.refetch()}
        >
          Retry
        </Button>
      </div>
    );
  }

  return (
    <ThemeForm
      // Another project's theme, or a newly saved revision, starts the form
      // again. Projects can share a revision number, so both make the key.
      key={`${projectId}/${saved.data.revision}`}
      projectId={projectId}
      saved={saved.data}
      draft={draft}
      canManage={canManage}
    />
  );
}

function useThemeForm({
  projectId,
  saved,
  draft,
}: {
  projectId: string;
  saved: SavedTheme;
  draft: ThemeDraft | undefined;
}) {
  const tabs = useStudioTabs();
  const queryClient = useQueryClient();
  // A draft keeps the revision it started from, so a save made elsewhere
  // meanwhile is a conflict rather than lost.
  const revision = draft?.revision ?? saved.revision;
  const save = useMutation({
    mutationFn: (theme: ProjectTheme) =>
      saveTheme({ data: { projectId, expectedRevision: revision, theme } }),
    onSuccess: async ({ autoPublish, ...next }) => {
      tabs.setThemeDraft(projectId, undefined);
      queryClient.setQueryData(themeQueryOptions(projectId).queryKey, next);

      for (const outcome of autoPublish) {
        if (outcome.published) {
          notify.success(
            'Theme saved and published',
            `Release #${outcome.releaseNumber} is live.`,
          );
        } else {
          notify.error(
            'Theme saved, but the site was not published',
            outcome.message,
          );
        }
      }

      if (autoPublish.length === 0) {
        notify.success('Theme saved');
      }

      await queryClient.invalidateQueries({ queryKey: releasesKey(projectId) });
    },
    onError: (cause) => notify.error('Theme not saved', cause.message),
  });

  /** Keeps the values as the draft, or forgets it when they match the save. */
  function keep(values: ProjectTheme) {
    tabs.setThemeDraft(
      projectId,
      JSON.stringify(values) === JSON.stringify(saved.theme)
        ? undefined
        : { values, revision },
    );
  }

  const form = useForm({
    defaultValues: draft?.values ?? saved.theme,
    listeners: { onChange: ({ formApi }) => keep(formApi.state.values) },
    onSubmit: async ({ value }) => {
      const parsed = projectTheme.safeParse(value);

      if (!parsed.success) {
        notify.error(
          'Theme not saved',
          parsed.error.issues[0]?.message ?? 'Check the tokens and try again.',
        );

        return;
      }

      await save.mutateAsync(parsed.data).catch(() => undefined);
    },
  });

  function discard() {
    form.reset(saved.theme);
    tabs.setThemeDraft(projectId, undefined);
  }

  function randomize() {
    const next = randomizeTheme(form.state.values);
    form.reset(next);
    keep(next);
  }

  return { form, discard, randomize, saving: save.isPending };
}

function ThemeForm({
  projectId,
  saved,
  draft,
  canManage,
}: {
  projectId: string;
  saved: SavedTheme;
  draft: ThemeDraft | undefined;
  canManage: boolean;
}) {
  const { form, discard, randomize, saving } = useThemeForm({
    projectId,
    saved,
    draft,
  });

  return (
    <form
      aria-label='Theme'
      className='flex h-full min-h-0 flex-col'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <div className='flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2'>
        <h1 className='mr-auto text-sm font-semibold'>Theme</h1>
        {canManage && (
          <>
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='cursor-pointer'
              onClick={randomize}
            >
              <Shuffle />
              Randomize
            </Button>
            <form.Subscribe
              selector={(state) =>
                JSON.stringify(state.values) !== JSON.stringify(saved.theme)
              }
            >
              {(changed) => (
                <>
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    disabled={!changed || saving}
                    className='cursor-pointer'
                    onClick={discard}
                  >
                    Discard
                  </Button>
                  <Button
                    type='submit'
                    size='sm'
                    disabled={!changed || saving}
                    aria-label='Save theme'
                    className='cursor-pointer'
                  >
                    {saving ? <Spinner /> : <Save />}
                    Save
                  </Button>
                </>
              )}
            </form.Subscribe>
          </>
        )}
      </div>
      {/* Side by side, the tokens and the previews scroll on their own, so the previews stay in view. Stacked, they scroll together. */}
      <div className='grid min-h-0 flex-1 overflow-auto @3xl/pane:grid-cols-[minmax(0,1fr)_21rem] @3xl/pane:grid-rows-[minmax(0,1fr)] @3xl/pane:overflow-hidden'>
        <fieldset
          disabled={!canManage}
          className='min-w-0 space-y-6 p-4 @3xl/pane:overflow-auto'
        >
          <SiteScheme form={form} />
          <ColorTokens form={form} />
          <NumberTokens form={form} kind='spacing' />
          <NumberTokens form={form} kind='radii' />
          <TextStyleTokens form={form} />
        </fieldset>
        <form.Subscribe selector={(state) => state.values}>
          {(theme) => (
            <aside
              aria-label='Theme preview'
              className='space-y-3 p-4 pt-0 @3xl/pane:overflow-auto @3xl/pane:pt-4 @3xl/pane:pl-0'
            >
              <ThemePreview theme={theme} scheme='light' />
              <ThemePreview theme={theme} scheme='dark' />
            </aside>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}

function SiteScheme({ form }: { form: ThemeFormApi }) {
  return (
    <form.Field name='colorScheme'>
      {(field) => (
        <TokenSection>
          <TokenSectionTitle id='site-scheme'>
            Published colors
          </TokenSectionTitle>
          <Select
            value={field.state.value}
            onValueChange={(value) =>
              field.handleChange(value as ProjectTheme['colorScheme'])
            }
          >
            <SelectTrigger
              aria-labelledby='site-scheme'
              className='w-full max-w-xs cursor-pointer'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(colorSchemes).map(([value, label]) => (
                <SelectItem
                  key={value}
                  value={value}
                  className='cursor-pointer'
                >
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </TokenSection>
      )}
    </form.Field>
  );
}

/** Move up, move down and delete, for the token at `index`. */
function RowActions({
  label,
  index,
  count,
  onMove,
  onRemove,
}: {
  label: string;
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <TokenActions>
      <TokenAction
        aria-label={`Move ${label} up`}
        disabled={index === 0}
        onClick={() => onMove(index, index - 1)}
      >
        <ArrowUp />
      </TokenAction>
      <TokenAction
        aria-label={`Move ${label} down`}
        disabled={index === count - 1}
        onClick={() => onMove(index, index + 1)}
      >
        <ArrowDown />
      </TokenAction>
      <TokenAction
        aria-label={`Delete ${label}`}
        onClick={() => onRemove(index)}
      >
        <Trash2 />
      </TokenAction>
    </TokenActions>
  );
}

function ColorTokens({ form }: { form: ThemeFormApi }) {
  return (
    <form.Field name='colors' mode='array'>
      {(list) => (
        <TokenSection aria-labelledby='theme-colors'>
          <TokenSectionHeader>
            <TokenSectionTitle id='theme-colors'>Colors</TokenSectionTitle>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              className='cursor-pointer'
              onClick={() =>
                list.pushValue({
                  id: newTokenId('color'),
                  name: uniqueTokenName('Color', list.state.value),
                  light: '#64748b',
                  dark: '#94a3b8',
                })
              }
            >
              <Plus />
              Add color
            </Button>
          </TokenSectionHeader>
          <TokenList>
            {list.state.value.map((token, index) => {
              const label = `Color ${index + 1}`;

              return (
                <TokenRow key={token.id}>
                  <form.Field name={`colors[${index}].name`}>
                    {(field) => (
                      <Input
                        aria-label={`${label} name`}
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.currentTarget.value)
                        }
                        className='h-8 w-40 text-xs'
                      />
                    )}
                  </form.Field>
                  {(['light', 'dark'] as const).map((scheme) => (
                    <ColorValue
                      key={scheme}
                      form={form}
                      index={index}
                      scheme={scheme}
                      label={`${label} ${scheme}`}
                    />
                  ))}
                  <RowActions
                    label={label}
                    index={index}
                    count={list.state.value.length}
                    onMove={list.moveValue}
                    onRemove={list.removeValue}
                  />
                </TokenRow>
              );
            })}
          </TokenList>
        </TokenSection>
      )}
    </form.Field>
  );
}

/** One of a color token's two values, typed or picked. */
function ColorValue({
  form,
  index,
  scheme,
  label,
}: {
  form: ThemeFormApi;
  index: number;
  scheme: ColorField;
  label: string;
}) {
  return (
    <form.Field name={`colors[${index}].${scheme}`}>
      {(field) => (
        <div className='flex items-center gap-1'>
          <ColorInput>
            <ColorInputTrigger aria-label={`Pick ${label}`} className='w-auto'>
              <ColorInputSwatch style={{ background: field.state.value }} />
            </ColorInputTrigger>
            <ColorInputContent>
              <ColorInputTitle>{label}</ColorInputTitle>
              <ColorPicker01
                value={
                  field.state.value === 'transparent'
                    ? '#ffffff'
                    : field.state.value
                }
                onChange={field.handleChange}
              />
            </ColorInputContent>
          </ColorInput>
          <Input
            aria-label={label}
            value={field.state.value}
            onChange={(event) => field.handleChange(event.currentTarget.value)}
            className='h-8 w-24 font-mono text-xs'
          />
        </div>
      )}
    </form.Field>
  );
}

const numberKinds = {
  spacing: { title: 'Spacing', item: 'Space', prefix: 'space', value: 16 },
  radii: { title: 'Radii', item: 'Radius', prefix: 'radius', value: 8 },
} as const;

function NumberTokens({
  form,
  kind,
}: {
  form: ThemeFormApi;
  kind: keyof typeof numberKinds;
}) {
  const details = numberKinds[kind];

  return (
    <form.Field name={kind} mode='array'>
      {(list) => (
        <TokenSection aria-labelledby={`theme-${kind}`}>
          <TokenSectionHeader>
            <TokenSectionTitle id={`theme-${kind}`}>
              {details.title}
            </TokenSectionTitle>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              className='cursor-pointer'
              onClick={() =>
                list.pushValue({
                  id: newTokenId(details.prefix),
                  name: uniqueTokenName(details.item, list.state.value),
                  value: details.value,
                })
              }
            >
              <Plus />
              Add {details.item.toLowerCase()}
            </Button>
          </TokenSectionHeader>
          <TokenList>
            {list.state.value.map((token, index) => {
              const label = `${details.item} ${index + 1}`;

              return (
                <TokenRow key={token.id}>
                  <form.Field name={`${kind}[${index}].name`}>
                    {(field) => (
                      <Input
                        aria-label={`${label} name`}
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.currentTarget.value)
                        }
                        className='h-8 w-40 text-xs'
                      />
                    )}
                  </form.Field>
                  <form.Field name={`${kind}[${index}].value`}>
                    {(field) => (
                      <NumberInput
                        aria-label={`${label} value`}
                        max={10000}
                        value={field.state.value}
                        onChange={(event) => {
                          const value = inputNumber(event.currentTarget);

                          if (value !== undefined) {
                            field.handleChange(value);
                          }
                        }}
                        className='w-24'
                      />
                    )}
                  </form.Field>
                  <RowActions
                    label={label}
                    index={index}
                    count={list.state.value.length}
                    onMove={list.moveValue}
                    onRemove={list.removeValue}
                  />
                </TokenRow>
              );
            })}
          </TokenList>
        </TokenSection>
      )}
    </form.Field>
  );
}

function TextStyleTokens({ form }: { form: ThemeFormApi }) {
  return (
    <form.Field name='textStyles' mode='array'>
      {(list) => (
        <TokenSection aria-labelledby='theme-text-styles'>
          <TokenSectionHeader>
            <TokenSectionTitle id='theme-text-styles'>
              Text styles
            </TokenSectionTitle>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              className='cursor-pointer'
              onClick={() =>
                list.pushValue({
                  id: newTokenId('text'),
                  name: uniqueTokenName('Text style', list.state.value),
                  fontFamily: 'sans-serif',
                  fontSize: 16,
                  fontWeight: '400',
                  lineHeight: 1.5,
                  letterSpacing: 0,
                })
              }
            >
              <Plus />
              Add text style
            </Button>
          </TokenSectionHeader>
          <TokenList>
            {list.state.value.map((token, index) => {
              const label = `Text style ${index + 1}`;

              return (
                <TokenRow key={token.id}>
                  <form.Field name={`textStyles[${index}].name`}>
                    {(field) => (
                      <Input
                        aria-label={`${label} name`}
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.currentTarget.value)
                        }
                        className='h-8 w-40 text-xs'
                      />
                    )}
                  </form.Field>
                  <form.Field name={`textStyles[${index}].fontFamily`}>
                    {(field) => (
                      <Select
                        value={field.state.value}
                        onValueChange={(value) =>
                          field.handleChange(pageFontFamily.parse(value))
                        }
                      >
                        <SelectTrigger
                          aria-label={`${label} font`}
                          size='sm'
                          className='w-36 cursor-pointer text-xs'
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {pageFontFamily.options.map((family) => (
                            <SelectItem
                              key={family}
                              value={family}
                              className='cursor-pointer'
                            >
                              {family}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </form.Field>
                  <form.Field name={`textStyles[${index}].fontWeight`}>
                    {(field) => (
                      <Select
                        value={field.state.value}
                        onValueChange={(value) =>
                          field.handleChange(pageFontWeight.parse(value))
                        }
                      >
                        <SelectTrigger
                          aria-label={`${label} weight`}
                          size='sm'
                          className='w-20 cursor-pointer text-xs'
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {pageFontWeight.options.map((weight) => (
                            <SelectItem
                              key={weight}
                              value={weight}
                              className='cursor-pointer'
                            >
                              {weight}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </form.Field>
                  <form.Field name={`textStyles[${index}].fontSize`}>
                    {(field) => (
                      <NumberInput
                        aria-label={`${label} size`}
                        min={1}
                        max={1000}
                        value={field.state.value}
                        onChange={(event) => {
                          const value = inputNumber(event.currentTarget);

                          if (value !== undefined) {
                            field.handleChange(value);
                          }
                        }}
                        className='w-16'
                      />
                    )}
                  </form.Field>
                  <form.Field name={`textStyles[${index}].lineHeight`}>
                    {(field) => (
                      <NumberInput
                        aria-label={`${label} line height`}
                        min={0.5}
                        max={5}
                        step={0.05}
                        value={field.state.value}
                        onChange={(event) => {
                          const value = inputNumber(event.currentTarget);

                          if (value !== undefined) {
                            field.handleChange(value);
                          }
                        }}
                        className='w-16'
                      />
                    )}
                  </form.Field>
                  <form.Field name={`textStyles[${index}].letterSpacing`}>
                    {(field) => (
                      <NumberInput
                        aria-label={`${label} letter spacing`}
                        min={-100}
                        max={100}
                        step={0.05}
                        value={field.state.value}
                        onChange={(event) => {
                          const value = inputNumber(event.currentTarget);

                          if (value !== undefined) {
                            field.handleChange(value);
                          }
                        }}
                        className='w-16'
                      />
                    )}
                  </form.Field>
                  <RowActions
                    label={label}
                    index={index}
                    count={list.state.value.length}
                    onMove={list.moveValue}
                    onRemove={list.removeValue}
                  />
                </TokenRow>
              );
            })}
          </TokenList>
        </TokenSection>
      )}
    </form.Field>
  );
}
