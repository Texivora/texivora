import { getRouteApi } from '@tanstack/react-router';
import {
  type BuiltinState,
  builtinState,
  type ElementState,
  elementStateKinds,
  type LoaderIcon,
  loaderIcon,
  nodeLoader,
  type PageDocument,
  type PageNode,
  removeElementState,
  stateConditionFromTree,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Popover,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { cn } from '@texivora/ui/lib/utils';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Layers2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import {
  overriddenStateGroups,
  resetStateOverride,
  stateChoiceKey,
  stateLabels,
} from '../../../-utils/state-overrides';
import { BarButton, BarPopoverContent } from '../bar-button';
import { loaderIcons } from '../canvas/loader-icons';
import { groupLabels } from '../override-marker';
import { StateConditionInput } from './condition';
import { useStatePreview } from './preview';
import { usePageSource } from './source';
import { stateOwnerName } from './switcher';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/** What an element shows in a built-in state it has no design for. */
const automaticNotes: Record<BuiltinState, string> = {
  loading: 'Shows the loader below until its data arrives.',
  error: 'Shows the nearest Error design around it, or the app’s Error page.',
  notFound:
    'Shows the nearest Not found design around it, if its data is required.',
  empty: 'Shows a short message in the list’s place.',
};

/** One state the element can show, as the menu lists it. */
type StateChoice = {
  key: string;
  label: string;
  note: string;
};

/**
 * The selected element's states in its action bar: choose one to see and
 * edit it on the canvas, set how it loads, add custom states, and choose
 * which of its parents' states it shows in.
 */
export function ElementStatesMenu({ node }: { node: PageNode }) {
  const source = usePageSource();
  const preview = useStatePreview();
  const navigate = pageRoute.useNavigate();
  const variables = useLinkableVariables();
  const saved = source?.document.nodes.find((item) => item.id === node.id);

  if (!source || !saved) {
    return null;
  }

  const { document, commit } = source;
  const states = saved.states ?? [];
  const kinds = elementStateKinds(
    document,
    saved,
    (variable) =>
      variables.find((item) => item.variable.id === variable)?.shape,
  );
  const choices: StateChoice[] = [
    { key: 'ready', label: 'Ready', note: '' },
    ...kinds.map((kind) => {
      const design = states.find((state) => state.kind === kind);

      return {
        key: kind,
        label: design?.name ?? stateLabels[kind],
        note: design ? 'Designed' : 'Automatic',
      };
    }),
    ...states
      .filter((state) => state.kind === 'custom')
      .map((state) => ({ key: state.id, label: state.name, note: 'Custom' })),
  ];
  const chosen =
    preview?.owner === node.id
      ? stateChoiceKey(states, preview.state)
      : undefined;

  function choose(key: string | undefined) {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        state: key,
        stateOwner: key ? node.id : undefined,
      }),
    });
  }

  function update(values: ElementState[]) {
    commit(withNode(document, { ...saved!, states: values }));
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton label='States' active={chosen !== undefined}>
          <Layers2 />
        </BarButton>
      </PopoverTrigger>
      <BarPopoverContent
        side='right'
        align='start'
        className='max-h-[70vh] w-64 gap-2 overflow-y-auto p-3 text-xs'
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <PopoverHeader className='flex-row items-center justify-between'>
          <PopoverTitle className='text-xs'>States</PopoverTitle>
          {chosen && (
            <Button
              type='button'
              size='xs'
              variant='ghost'
              onClick={() => choose(undefined)}
            >
              Follow data
            </Button>
          )}
        </PopoverHeader>
        <div role='listbox' aria-label='States' className='grid gap-0.5'>
          {choices.map((choice) => (
            <Button
              key={choice.key}
              type='button'
              size='xs'
              variant={chosen === choice.key ? 'secondary' : 'ghost'}
              role='option'
              aria-selected={chosen === choice.key}
              className='w-full cursor-pointer justify-start'
              onClick={() => choose(choice.key)}
            >
              <Check
                className={cn(
                  'size-3.5 shrink-0',
                  chosen !== choice.key && 'invisible',
                )}
              />
              <span className='truncate font-medium'>{choice.label}</span>
              <span className='ml-auto shrink-0 text-muted-foreground'>
                {choice.note}
              </span>
            </Button>
          ))}
        </div>
        {chosen && (
          <ChosenState
            node={saved}
            document={document}
            chosen={chosen}
            onChange={commit}
            onStates={update}
            onRemoved={() => choose(undefined)}
          />
        )}
        <EnclosingStateChanges
          node={saved}
          document={document}
          onChange={commit}
        />
        <Button
          type='button'
          size='xs'
          variant='outline'
          disabled={states.length >= 16}
          onClick={() => {
            const condition = stateConditionFromTree({
              type: 'value',
              value: false,
            });

            if (condition.success) {
              const id = crypto.randomUUID();

              update([
                ...states,
                {
                  id,
                  kind: 'custom',
                  name: 'Custom state',
                  condition: condition.data,
                },
              ]);
              choose(id);
            }
          }}
        >
          <Plus />
          Add state…
        </Button>
        <ShowIn node={saved} document={document} onChange={commit} />
      </BarPopoverContent>
    </Popover>
  );
}

/** The page with one element replaced. */
function withNode(document: PageDocument, node: PageNode): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((item) => (item.id === node.id ? node : item)),
  };
}

/** Settings of the state shown on the canvas. */
function ChosenState({
  node,
  document,
  chosen,
  onChange,
  onStates,
  onRemoved,
}: {
  node: PageNode;
  document: PageDocument;
  chosen: string;
  onChange: (document: PageDocument) => void;
  onStates: (states: ElementState[]) => void;
  onRemoved: () => void;
}) {
  const states = node.states ?? [];
  const builtin = builtinState.safeParse(chosen);

  if (builtin.success) {
    const kind = builtin.data;
    const design = states.find((state) => state.kind === kind);

    if (!design) {
      return (
        <div className='grid gap-2 border-t pt-2'>
          <p className='text-muted-foreground'>
            {automaticNotes[kind]} Edit the canvas to design it instead.
          </p>
          {kind === 'loading' && (
            <LoaderChoice node={node} document={document} onChange={onChange} />
          )}
        </div>
      );
    }

    return (
      <div className='grid gap-2 border-t pt-2'>
        <StateChanges
          node={node}
          document={document}
          state={design.id}
          onChange={onChange}
        />
        <Button
          type='button'
          size='xs'
          variant='outline'
          onClick={() =>
            onChange(removeElementState(document, node.id, design.id))
          }
        >
          <RotateCcw />
          Use the automatic {stateLabels[kind]}
        </Button>
      </div>
    );
  }

  const index = states.findIndex((state) => state.id === chosen);
  const state = states[index];

  if (state?.kind !== 'custom') {
    return null;
  }

  function move(offset: -1 | 1) {
    const reordered = [...states];
    [reordered[index + offset], reordered[index]] = [
      reordered[index]!,
      reordered[index + offset]!,
    ];
    onStates(reordered);
  }

  return (
    <div className='grid gap-2 border-t pt-2'>
      <Input
        aria-label='State name'
        key={`${state.id}/${state.name}`}
        defaultValue={state.name}
        maxLength={60}
        className='h-7 text-xs'
        onBlur={(event) => {
          const name = event.target.value.trim();

          if (name && name !== state.name) {
            onStates(
              states.map((other) =>
                other.id === state.id ? { ...state, name } : other,
              ),
            );
          }
        }}
      />
      <StateConditionInput
        value={state.condition}
        onChange={(condition) =>
          onStates(
            states.map((other) =>
              other.id === state.id ? { ...state, condition } : other,
            ),
          )
        }
      />
      <StateChanges
        node={node}
        document={document}
        state={state.id}
        onChange={onChange}
      />
      <div className='flex items-center gap-1'>
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label={`Move ${state.name} state up`}
          disabled={states[index - 1]?.kind !== 'custom'}
          onClick={() => move(-1)}
        >
          <ArrowUp />
        </Button>
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label={`Move ${state.name} state down`}
          disabled={index === states.length - 1}
          onClick={() => move(1)}
        >
          <ArrowDown />
        </Button>
        <Button
          type='button'
          size='xs'
          variant='ghost'
          className='ml-auto'
          onClick={() => {
            onChange(removeElementState(document, node.id, state.id));
            onRemoved();
          }}
        >
          <Trash2 />
          Remove state
        </Button>
      </div>
    </div>
  );
}

/**
 * How the element looks while its data loads: a skeleton of itself, or an
 * icon centered in its box. Elements inside it follow its choice unless
 * they make their own.
 */
function LoaderChoice({
  node,
  document,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  onChange: (document: PageDocument) => void;
}) {
  const loader = nodeLoader(document, node);
  // Without a choice of its own, an element follows the one around it.
  const inherits = node.parentId !== null && !node.loader;

  function choose(next: PageNode['loader']) {
    const { loader: _own, ...rest } = node;

    onChange(withNode(document, next ? { ...rest, loader: next } : rest));
  }

  return (
    <div className='grid gap-2'>
      <Select
        value={inherits ? 'inherit' : loader.type}
        onValueChange={(type) => {
          if (type === 'inherit') {
            choose(undefined);
          } else if (type === 'indicator') {
            choose({ type: 'indicator', icon: 'spinner' });
          } else {
            choose({ type: 'skeleton' });
          }
        }}
      >
        <SelectTrigger aria-label='Loader' size='sm' className='h-7 text-xs'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {node.parentId !== null && (
            <SelectItem value='inherit'>Same as around it</SelectItem>
          )}
          <SelectItem value='skeleton'>Skeleton</SelectItem>
          <SelectItem value='indicator'>Loading indicator</SelectItem>
        </SelectContent>
      </Select>
      {loader.type === 'indicator' && (
        <div
          role='radiogroup'
          aria-label='Loading icon'
          className='flex flex-wrap gap-1'
        >
          {loaderIcon.options.map((icon: LoaderIcon) => {
            const { icon: Icon, label } = loaderIcons[icon];

            return (
              <Button
                key={icon}
                type='button'
                role='radio'
                aria-checked={loader.icon === icon}
                aria-label={label}
                size='icon-xs'
                variant={loader.icon === icon ? 'secondary' : 'ghost'}
                onClick={() => choose({ type: 'indicator', icon })}
              >
                <Icon />
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * While an enclosing element's state is designed, what that state changes on
 * this element, each with a reset.
 */
function EnclosingStateChanges({
  node,
  document,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  onChange: (document: PageDocument) => void;
}) {
  const preview = useStatePreview();
  const owner = document.nodes.find((item) => item.id === preview?.owner);
  const design = owner?.states?.find(
    (state) => state.id === preview?.state || state.kind === preview?.state,
  );

  if (!owner || !design || owner.id === node.id) {
    return null;
  }

  return (
    <StateChanges
      node={node}
      document={document}
      state={design.id}
      label={`Changed in ${stateOwnerName(owner)}: ${design.name}`}
      onChange={onChange}
    />
  );
}

/** What a state changes on this element, each with a reset. */
function StateChanges({
  node,
  document,
  state,
  label = 'Changed in this state',
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  state: string;
  label?: string;
  onChange: (document: PageDocument) => void;
}) {
  const groups = overriddenStateGroups(node, state);

  if (groups.length === 0) {
    return null;
  }

  return (
    <div className='flex flex-wrap items-center gap-1'>
      <span className='text-muted-foreground'>{label}:</span>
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

/** Which state of an enclosing element this one shows in, if not all. */
function ShowIn({
  node,
  document,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  onChange: (document: PageDocument) => void;
}) {
  const owners: PageNode[] = [];
  let parent = document.nodes.find((item) => item.id === node.parentId);

  while (parent) {
    if (parent.states?.length) {
      owners.unshift(parent);
    }

    parent = document.nodes.find((item) => item.id === parent?.parentId);
  }

  if (owners.length === 0 && !node.showIn) {
    return null;
  }

  return (
    <div className='grid gap-1 border-t pt-2'>
      <span className='text-muted-foreground'>Show in</span>
      <Select
        value={
          node.showIn ? `${node.showIn.owner}/${node.showIn.states[0]}` : 'all'
        }
        onValueChange={(value) => {
          const [owner = '', id = ''] = value.split('/');
          const { showIn: _showIn, ...own } = node;

          onChange(
            withNode(
              document,
              value === 'all'
                ? own
                : { ...own, showIn: { owner, states: [id] } },
            ),
          );
        }}
      >
        <SelectTrigger aria-label='Show in' size='sm' className='h-7 text-xs'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='all'>All states</SelectItem>
          {owners.flatMap((owner) => [
            <SelectItem key={`${owner.id}/ready`} value={`${owner.id}/ready`}>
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
    </div>
  );
}
