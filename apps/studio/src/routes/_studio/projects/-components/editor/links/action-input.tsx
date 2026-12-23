import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import {
  actionLink,
  linkAction,
  type PageAction,
  type PageDocument,
  pageRoleOf,
} from '@texivora/kernel';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import { useState } from 'react';
import { pagesQueryOptions } from '../../../-utils/pages';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from '../inspector-row';
import { InspectorSelectTrigger } from '../inspector-select-trigger';

type ActionType = 'none' | 'url' | 'page';

function typeOf(action: PageAction | undefined, required: boolean): ActionType {
  if (!action) {
    return required ? 'url' : 'none';
  }

  return action.type === 'navigate' ? 'page' : 'url';
}

/**
 * What pressing something opens: a link, a page of the app, or nothing,
 * unless it is `required`. Choosing another kind clears the action until its
 * destination is given.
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
      <InspectorRow>
        <InspectorRowLabel>Action</InspectorRowLabel>
        <InspectorRowControl>
          <Select
            value={type}
            onValueChange={(value) => {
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
            </SelectContent>
          </Select>
        </InspectorRowControl>
      </InspectorRow>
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
        <InspectorRow>
          <InspectorRowLabel>Page</InspectorRowLabel>
          <InspectorRowControl>
            <Select
              value={action?.type === 'navigate' ? action.pageId : ''}
              onValueChange={(pageId) => onChange({ type: 'navigate', pageId })}
            >
              <InspectorSelectTrigger aria-label='Destination page'>
                <SelectValue placeholder='Choose a page' />
              </InspectorSelectTrigger>
              <SelectContent className='z-100'>
                {linkable?.map((page) => (
                  <SelectItem key={page.id} value={page.id}>
                    {page.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </InspectorRowControl>
        </InspectorRow>
      )}
      {error && (
        <p role='alert' className='text-xs text-destructive'>
          {error}
        </p>
      )}
    </>
  );
}
