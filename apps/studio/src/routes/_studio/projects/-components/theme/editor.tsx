import { useForm } from '@tanstack/react-form';
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  isMonospace,
  type ProjectTheme,
  pageFontFamily,
  pageFontWeight,
  projectTheme,
  randomizeTheme,
  uniqueTokenName,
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
import { Plus } from 'lucide-react';
import { createContext, type ReactNode, useContext } from 'react';
import { saveTheme } from '../../../../../server/functions';
import { useStudioTabs } from '../../../-components/tabs/state';
import { notify } from '../../../-utils/notify';
import { useProjectFonts } from '../../-utils/fonts';
import { inputNumber } from '../../-utils/number-input';
import { releasesKey, tellPublished } from '../../-utils/releases';
import {
  newTokenId,
  themeQueryOptions,
  useProjectTheme,
} from '../../-utils/theme';
import { NumberInput } from '../editor/number-input';
import { FontItems } from '../fonts';
import { SortableTokenRow } from './sortable-row';
import {
  TokenList,
  TokenSection,
  TokenSectionHeader,
  TokenSectionTitle,
} from './token-section';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export type ThemeFormApi = ReturnType<typeof useThemeForm>['form'];
type ThemeFormState = ReturnType<typeof useThemeForm>;
type ColorField = 'light' | 'dark';

export const colorSchemes = {
  light: 'Light',
  dark: 'Dark',
  system: "Match the visitor's device",
} as const satisfies Record<ProjectTheme['colorScheme'], string>;

/** The project's theme form, starting from its draft or its saved theme. */
export function useThemeForm() {
  const { projectId } = projectRoute.useParams();
  const { data: saved } = useSuspenseQuery(themeQueryOptions(projectId));
  const { draft } = useProjectTheme(projectId);
  const fonts = useProjectFonts(projectId);
  const tabs = useStudioTabs();
  const queryClient = useQueryClient();
  // A draft keeps the revision it started from, so a save made elsewhere
  // meanwhile is a conflict rather than lost.
  const revision = draft?.revision ?? saved.revision;
  const save = useMutation({
    mutationFn: (input: { theme: ProjectTheme; proposalId?: string }) =>
      saveTheme({ data: { projectId, expectedRevision: revision, ...input } }),
    onSuccess: async ({ autoPublish, ...next }) => {
      tabs.setThemeDraft(projectId, undefined);
      queryClient.setQueryData(themeQueryOptions(projectId).queryKey, next);

      tellPublished('Theme saved', autoPublish);

      if (autoPublish.length === 0) {
        notify.success('Theme saved');
      }

      await queryClient.invalidateQueries({ queryKey: releasesKey(projectId) });
    },
    onError: (cause) => notify.error('Theme not saved', cause.message),
  });

  /** Keeps the values as the draft, or forgets it when they match the save. */
  function keep(values: ProjectTheme, proposalId = draft?.proposalId) {
    tabs.setThemeDraft(
      projectId,
      JSON.stringify(values) === JSON.stringify(saved.theme)
        ? undefined
        : { values, revision, ...(proposalId && { proposalId }) },
    );
  }

  const form = useForm({
    defaultValues: draft?.values ?? saved.theme,
    listeners: { onChange: ({ formApi }) => keep(formApi.state.values) },
    onSubmitMeta: { proposalId: draft?.proposalId },
    onSubmit: async ({ value, meta: { proposalId } }) => {
      const parsed = projectTheme.safeParse(value);

      if (!parsed.success) {
        notify.error(
          'Theme not saved',
          parsed.error.issues[0]?.message ?? 'Check the tokens and try again.',
        );

        return;
      }

      await save
        .mutateAsync({
          theme: parsed.data,
          ...(proposalId && { proposalId }),
        })
        .catch(() => undefined);
    },
  });

  function discard() {
    form.reset(saved.theme);
    tabs.setThemeDraft(projectId, undefined);
  }

  /** Puts other values in the form, as the draft. An agent can propose them. */
  function replace(next: ProjectTheme, proposalId?: string) {
    form.reset(next);
    keep(next, proposalId);
  }

  function randomize() {
    const families = fonts
      .filter(({ isOffered, family }) => isOffered && !isMonospace(family))
      .map(({ family }) => family);
    replace(randomizeTheme(form.state.values, families));
  }

  return {
    form,
    discard,
    randomize,
    replace,
    saved,
    saving: save.isPending,
    /** Whether the form has changes that are not saved yet. */
    unsaved: draft !== undefined,
  };
}

const ThemeFormContext = createContext<ThemeFormState | undefined>(undefined);

/**
 * Shares one theme form between the screen's toolbar and its tokens. Key it
 * by the saved revision so a new save starts the form again.
 */
export function ThemeFormProvider({ children }: { children: ReactNode }) {
  const state = useThemeForm();

  return (
    <ThemeFormContext.Provider value={state}>
      {children}
    </ThemeFormContext.Provider>
  );
}

/** The theme form of the nearest `ThemeFormProvider`. */
export function useThemeFormContext() {
  const state = useContext(ThemeFormContext);

  if (!state) {
    throw new Error('useThemeFormContext needs a ThemeFormProvider.');
  }

  return state;
}

export function SiteScheme({ form }: { form: ThemeFormApi }) {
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

export function ColorTokens({ form }: { form: ThemeFormApi }) {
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
                <SortableTokenRow
                  key={token.id}
                  list='colors'
                  label={label}
                  index={index}
                  count={list.state.value.length}
                  onMove={list.moveValue}
                  onRemove={list.removeValue}
                >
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
                </SortableTokenRow>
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

export function NumberTokens({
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
                <SortableTokenRow
                  key={token.id}
                  list={kind}
                  label={label}
                  index={index}
                  count={list.state.value.length}
                  onMove={list.moveValue}
                  onRemove={list.removeValue}
                >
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
                </SortableTokenRow>
              );
            })}
          </TokenList>
        </TokenSection>
      )}
    </form.Field>
  );
}

export function TextStyleTokens({ form }: { form: ThemeFormApi }) {
  const { projectId } = projectRoute.useParams();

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
                <SortableTokenRow
                  key={token.id}
                  list='textStyles'
                  label={label}
                  index={index}
                  count={list.state.value.length}
                  onMove={list.moveValue}
                  onRemove={list.removeValue}
                >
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
                          <FontItems current={field.state.value} />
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
                        className='w-20'
                      />
                    )}
                  </form.Field>
                  <form.Field name={`textStyles[${index}].lineHeight`}>
                    {(field) => (
                      <NumberInput
                        aria-label={`${label} line height`}
                        min={0.5}
                        max={5}
                        value={field.state.value}
                        onChange={(event) => {
                          const value = inputNumber(event.currentTarget);

                          if (value !== undefined) {
                            field.handleChange(value);
                          }
                        }}
                        className='w-20'
                      />
                    )}
                  </form.Field>
                  <form.Field name={`textStyles[${index}].letterSpacing`}>
                    {(field) => (
                      <NumberInput
                        aria-label={`${label} letter spacing`}
                        min={-100}
                        max={100}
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
                </SortableTokenRow>
              );
            })}
          </TokenList>
        </TokenSection>
      )}
    </form.Field>
  );
}
