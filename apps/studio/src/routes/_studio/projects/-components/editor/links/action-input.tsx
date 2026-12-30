import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import {
  actionLink,
  linkAction,
  type PageAction,
  type PageDocument,
  pageRoleOf,
  pluginActionKey,
} from '@texivora/kernel';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectSeparator,
  SelectValue,
} from '@texivora/ui/components/select';
import { useState } from 'react';
import {
  usePluginAction,
  usePluginActions,
} from '../../../-hooks/plugin-actions';
import { pagesQueryOptions } from '../../../-utils/pages';
import { InspectorSelectTrigger } from '../inspector-select-trigger';

type ActionType = 'none' | 'url' | 'page' | 'plugin';

function typeOf(action: PageAction | undefined, required: boolean): ActionType {
  if (!action) {
    return required ? 'url' : 'none';
  }

  switch (action.type) {
    case 'navigate':
      return 'page';
    case 'plugin':
      return 'plugin';
    default:
      return 'url';
  }
}

/**
 * What pressing something does: open a link or a page of the app, what an
 * installed plugin adds, or nothing, unless it is `required`. Choosing another
 * kind clears the action until its destination is given.
 */
export function ActionInput({
  action,
  document,
  required = false,
  onChange,
}: {
  action: PageAction | undefined;
  document: PageDocument;
  required?: boolean;
  onChange: (action: PageAction | undefined) => void;
}) {
  const { projectId, partId } = useParams({ strict: false });
  const pages = useQuery({
    ...pagesQueryOptions(projectId ?? '', partId ?? ''),
    enabled: !!projectId && !!partId,
  });
  // Nobody goes to a Not found or Error page on purpose.
  const linkable = pages.data?.filter((page) => !pageRoleOf(page.slug));
  // Nothing for a page that was deleted, or that you can't see.
  const target = linkable?.find(
    ({ id }) => action?.type === 'navigate' && id === action.pageId,
  );
  const { actions: pluginActions = [] } = usePluginActions();
  const { pluginAction, isMissing } = usePluginAction(action);
  const [type, setType] = useState(() => typeOf(action, required));
  const [error, setError] = useState('');

  function applyLink(value: string) {
    const next = linkAction(value, document.nodes);

    if (next) {
      setError('');
      onChange(next);

      return;
    }

    setError(
      value.trim().startsWith('#')
        ? 'No layer has that name.'
        : 'Use a valid website, email, telephone or section link.',
    );
  }

  return (
    <>
      <ActionRow isSmall>
        <ActionRowTitle>Action</ActionRowTitle>
        <ActionRowAction>
          <Select
            value={action?.type === 'plugin' ? pluginActionKey(action) : type}
            onValueChange={(value) => {
              const chosen = pluginActions.find(
                ({ plugin, name }) =>
                  pluginActionKey({ plugin, action: name }) === value,
              );

              if (chosen) {
                setType('plugin');
                setError('');
                onChange({
                  type: 'plugin',
                  plugin: chosen.plugin,
                  action: chosen.name,
                });

                return;
              }

              setType(value as ActionType);
              setError('');
              onChange(undefined);
            }}
          >
            <InspectorSelectTrigger aria-label='Click action'>
              <SelectValue />
            </InspectorSelectTrigger>
            <SelectContent className='z-100'>
              {!required && <SelectItem value='none'>No action</SelectItem>}
              <SelectItem value='url'>Open link</SelectItem>
              <SelectItem value='page'>Go to page</SelectItem>
              {pluginActions.length > 0 && (
                <SelectGroup>
                  <SelectSeparator />
                  {pluginActions.map(({ plugin, name, label }) => (
                    <SelectItem
                      key={`${plugin}/${name}`}
                      value={pluginActionKey({ plugin, action: name })}
                    >
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
            </SelectContent>
          </Select>
        </ActionRowAction>
        {pluginAction && (
          <ActionRowDescription>
            {pluginAction.description}
          </ActionRowDescription>
        )}
      </ActionRow>
      {type === 'url' && (
        <div className='space-y-1 pt-1'>
          <Input
            aria-label='Link URL'
            placeholder='https://example.com'
            className='h-8 text-xs'
            defaultValue={
              action && action.type !== 'navigate'
                ? actionLink(action, document)
                : ''
            }
            onBlur={(event) => applyLink(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                applyLink(event.currentTarget.value);
              }
            }}
          />
          <p className='text-xs text-muted-foreground'>
            Use #name to scroll to the layer with that name.
          </p>
        </div>
      )}
      {type === 'page' && (
        <ActionRow isSmall>
          <ActionRowTitle>Page</ActionRowTitle>
          <ActionRowAction>
            <Select
              value={target?.id ?? ''}
              onValueChange={(pageId) => onChange({ type: 'navigate', pageId })}
            >
              <InspectorSelectTrigger aria-label='Destination page'>
                <SelectValue
                  placeholder={
                    linkable && action?.type === 'navigate'
                      ? 'Page not available'
                      : 'Choose a page'
                  }
                />
              </InspectorSelectTrigger>
              <SelectContent className='z-100'>
                {linkable?.map((page) => (
                  <SelectItem key={page.id} value={page.id}>
                    {page.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ActionRowAction>
        </ActionRow>
      )}
      {isMissing && (
        <p role='alert' className='text-xs text-destructive'>
          The plugin this action comes from is not installed. Install it again
          or choose another action before publishing.
        </p>
      )}
      {error && (
        <p role='alert' className='text-xs text-destructive'>
          {error}
        </p>
      )}
    </>
  );
}
