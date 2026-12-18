import { getRouteApi } from '@tanstack/react-router';
import {
  builtinState,
  type ElementState,
  type PageDocument,
  type PageNode,
  removeElementState,
  stateConditionFromTree,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { ArrowDown, ArrowUp, RotateCcw, Trash2 } from 'lucide-react';
import {
  overriddenStateGroups,
  resetStateOverride,
} from '../../../-utils/state-overrides';
import { InspectorSection, InspectorSectionTitle } from '../inspector-section';
import { groupLabels } from '../override-marker';
import { StateConditionInput } from './condition';
import { stateOwnerName } from './switcher';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);
const labels = {
  loading: 'Loading',
  error: 'Error',
  notFound: 'Not found',
  empty: 'Empty',
};

export function ElementStates({
  node,
  document,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  onChange: (document: PageDocument) => void;
}) {
  const navigate = pageRoute.useNavigate();
  const { state, stateOwner } = pageRoute.useSearch();
  const states = node.states ?? [];
  const owners: PageNode[] = [node];
  let parent = document.nodes.find((item) => item.id === node.parentId);

  while (parent) {
    owners.unshift(parent);
    parent = document.nodes.find((item) => item.id === parent?.parentId);
  }

  function update(values: ElementState[]) {
    onChange({
      ...document,
      nodes: document.nodes.map((item) =>
        item.id === node.id ? { ...item, states: values } : item,
      ),
    });
  }

  function choose(id: string | undefined) {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        state: id,
        stateOwner: id ? node.id : undefined,
      }),
    });
  }

  return (
    <InspectorSection>
      <InspectorSectionTitle>States</InspectorSectionTitle>
      <p className='text-xs text-muted-foreground'>
        The canvas follows development data. Design a state to change how this
        element and its contents look in it.
      </p>
      {stateOwner && state && state !== 'ready' && (
        <StateChanges
          node={node}
          document={document}
          state={state}
          onChange={onChange}
        />
      )}
      {states.map((item, index) => (
        <div key={item.id} className='grid min-w-0 gap-2 rounded border p-2'>
          <Input
            aria-label={`Name of ${item.name} state`}
            key={`${item.id}/${item.name}`}
            defaultValue={item.name}
            maxLength={60}
            onBlur={(event) => {
              const name = event.target.value.trim();

              if (name) {
                update(
                  states.map((other) =>
                    other.id === item.id ? { ...item, name } : other,
                  ),
                );
              }
            }}
          />
          <div className='flex flex-wrap items-center gap-1'>
            <Button
              type='button'
              size='sm'
              variant={
                state === item.id && stateOwner === node.id
                  ? 'secondary'
                  : 'outline'
              }
              onClick={() => choose(item.id)}
            >
              Design {item.name}
            </Button>
            {item.kind === 'custom' && (
              <>
                <Button
                  type='button'
                  size='icon-xs'
                  variant='ghost'
                  aria-label={`Move ${item.name} state up`}
                  disabled={index === 0 || states[index - 1]?.kind !== 'custom'}
                  onClick={() => {
                    const reordered = [...states];
                    [reordered[index - 1], reordered[index]] = [
                      reordered[index]!,
                      reordered[index - 1]!,
                    ];
                    update(reordered);
                  }}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type='button'
                  size='icon-xs'
                  variant='ghost'
                  aria-label={`Move ${item.name} state down`}
                  disabled={index === states.length - 1}
                  onClick={() => {
                    const reordered = [...states];
                    [reordered[index + 1], reordered[index]] = [
                      reordered[index]!,
                      reordered[index + 1]!,
                    ];
                    update(reordered);
                  }}
                >
                  <ArrowDown />
                </Button>
              </>
            )}
            <Button
              type='button'
              size='icon-xs'
              variant='ghost'
              aria-label={`Remove ${item.name} state`}
              onClick={() => {
                onChange(removeElementState(document, node.id, item.id));

                if (state === item.id) {
                  choose(undefined);
                }
              }}
            >
              <Trash2 />
            </Button>
          </div>
          {item.kind === 'custom' && (
            <StateConditionInput
              value={item.condition}
              onChange={(condition) =>
                update(
                  states.map((other) =>
                    other.id === item.id ? { ...item, condition } : other,
                  ),
                )
              }
            />
          )}
        </div>
      ))}
      <Select
        value=''
        disabled={states.length >= 16}
        onValueChange={(kind) => {
          const id = crypto.randomUUID();
          const parsed = stateConditionFromTree({
            type: 'value',
            value: false,
          });

          if (kind === 'custom' && parsed.success) {
            update([
              ...states,
              { id, kind, name: 'Custom state', condition: parsed.data },
            ]);
          } else {
            const builtin = builtinState.safeParse(kind);

            if (builtin.success) {
              update([
                ...states.filter((item) => item.kind !== 'custom'),
                { id, kind: builtin.data, name: labels[builtin.data] },
                ...states.filter((item) => item.kind === 'custom'),
              ]);
            }
          }
        }}
      >
        <SelectTrigger aria-label='Add state'>
          <SelectValue placeholder='Add state' />
        </SelectTrigger>
        <SelectContent>
          {builtinState.options
            .filter((kind) => !states.some((item) => item.kind === kind))
            .map((kind) => (
              <SelectItem key={kind} value={kind}>
                {labels[kind]}
              </SelectItem>
            ))}
          <SelectItem value='custom'>Custom state</SelectItem>
        </SelectContent>
      </Select>
      {node.parentId !== null &&
        owners.some((owner) => owner.states?.length) && (
          <Select
            value={
              node.showIn
                ? `${node.showIn.owner}/${node.showIn.states[0]}`
                : 'all'
            }
            onValueChange={(value) => {
              const [owner = '', id = ''] = value.split('/');
              const { showIn: _showIn, ...own } = node;
              const shown: PageNode =
                value === 'all'
                  ? own
                  : { ...own, showIn: { owner, states: [id] } };

              onChange({
                ...document,
                nodes: document.nodes.map((item) =>
                  item.id === node.id ? shown : item,
                ),
              });
            }}
          >
            <SelectTrigger aria-label='Show in'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='all'>All states</SelectItem>
              {owners
                .filter((owner) => owner.states?.length)
                .flatMap((owner) => [
                  <SelectItem
                    key={`${owner.id}/ready`}
                    value={`${owner.id}/ready`}
                  >
                    {stateOwnerName(owner)}: Ready
                  </SelectItem>,
                  ...(owner.states ?? []).map((item) => (
                    <SelectItem key={item.id} value={`${owner.id}/${item.id}`}>
                      {stateOwnerName(owner)}: {item.name}
                    </SelectItem>
                  )),
                ])}
            </SelectContent>
          </Select>
        )}
    </InspectorSection>
  );
}

/** What the chosen state changes on this element, each with a reset. */
function StateChanges({
  node,
  document,
  state,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  state: string;
  onChange: (document: PageDocument) => void;
}) {
  const groups = overriddenStateGroups(node, state);

  if (groups.length === 0) {
    return null;
  }

  return (
    <div className='flex flex-wrap items-center gap-1'>
      <span className='text-xs text-muted-foreground'>
        Changed in this state:
      </span>
      {groups.map((group) => (
        <Button
          key={group}
          type='button'
          size='xs'
          variant='outline'
          aria-label={`Reset ${groupLabels[group]} in this state`}
          onClick={() =>
            onChange(resetStateOverride(document, node.id, state, group))
          }
        >
          <RotateCcw />
          {groupLabels[group]}
        </Button>
      ))}
    </div>
  );
}
