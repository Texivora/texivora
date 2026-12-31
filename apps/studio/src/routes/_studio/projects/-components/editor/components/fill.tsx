import { Link } from '@tanstack/react-router';
import {
  ActionRow,
  ActionRowAction,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import {
  type Component,
  type ComponentFill,
  type ComponentProp,
  type CopyNode,
  createVariable,
} from '@texivora/kernel';
import { parseQuery } from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { SlidersHorizontal } from 'lucide-react';
import { use } from 'react';
import { useCollections } from '../../../-hooks/collections';
import { useComponents } from '../../../-hooks/components';
import { useEditedPage } from '../../../-hooks/edited-page';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { usePageElements } from '../../../-hooks/page-elements';
import { useProjectPermission } from '../../../-hooks/project-access';
import { useSaveVariables } from '../../../-hooks/variables';
import {
  fillCopy,
  fittingColumns,
  setCopyList,
  setFilledProp,
  unfillCopy,
} from '../../../-utils/component-fill';
import { propBindingSlots } from '../../../-utils/component-props';
import {
  allItemsSql,
  type LinkableVariable,
  variableColumns,
  variableNameFrom,
} from '../../../-utils/variables';
import { BarButton } from '../bar-button';
import { ValueDisplayInput } from '../links/display';
import { NewVariableLink } from '../links/new-variable';
import { usePageSource } from '../states/source';
import { CopyDesignContext } from './copy-design';
import { FillList } from './fill-list';

/** Chooses the variable that fills a copy, and how its data is shown. */
export function CopyFill({
  node,
  onClose,
}: {
  node: CopyNode;
  onClose: () => void;
}) {
  const source = usePageSource();
  const variables = useLinkableVariables();
  const collections = useCollections();
  const canEditData = useProjectPermission('editor.editData');
  const page = useEditedPage();
  const saveVariables = useSaveVariables();
  const elements = usePageElements();
  const { document: components } = useComponents();
  const design = use(CopyDesignContext);
  // Props just created can be mapped before they are saved.
  const component =
    design?.component?.id === node.component
      ? design.component
      : components.components.find((item) => item.id === node.component);

  if (!source || !component) {
    return null;
  }

  const { commit, document } = source;
  const { fill } = node;
  const variable = variables.find(
    (item) => item.variable.id === fill?.variable,
  );

  async function connectCollection(id: string) {
    const collection = collections.find((item) => item.id === id);

    if (!collection || !source || !component) {
      return;
    }

    const sql = allItemsSql(collection);
    const { query } = parseQuery(sql, collections);

    if (!query) {
      return;
    }

    let createdId = '';

    try {
      const saved = await saveVariables.mutateAsync((current) => {
        const created = createVariable(
          current,
          variableNameFrom(collection.slug),
          {
            type: 'query',
            query: JSON.parse(JSON.stringify(query)),
            inputs: {},
          },
          page.id,
        );
        createdId = created.id;

        return { ...current, variables: [...current.variables, created] };
      });
      const created = saved.variables.variables.find(
        (item) => item.id === createdId,
      );
      const latest = source.latest();

      if (
        created &&
        latest.document.nodes.some(
          (item) =>
            item.id === node.id &&
            item.type === 'component' &&
            item.component === component.id,
        )
      ) {
        latest.commit(
          fillCopy(
            latest.document,
            node.id,
            component,
            {
              variable: created,
              ...variableColumns(created, sql, collections),
            },
            elements,
          ),
        );
      }
    } catch {
      // The variable mutation reports the failure and leaves the copy as it was.
    }
  }

  function choose(id: string) {
    if (id.startsWith('collection:')) {
      void connectCollection(id.slice('collection:'.length));

      return;
    }

    const next = variables.find((item) => item.variable.id === id);

    if (!component || id === fill?.variable) {
      return;
    }

    commit(
      next
        ? fillCopy(document, node.id, component, next, elements)
        : unfillCopy(document, node.id, component),
    );
  }

  return (
    <>
      <PopoverHeader>
        <PopoverTitle className='text-xs'>Connect data</PopoverTitle>
      </PopoverHeader>
      <Select
        value={fill?.variable ?? 'none'}
        onValueChange={choose}
        disabled={saveVariables.isPending}
      >
        <SelectTrigger
          size='sm'
          aria-label='Data source'
          className='w-full text-xs'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='none'>Nothing</SelectItem>
          {fill && !variable && (
            <SelectItem value={fill.variable}>Missing variable</SelectItem>
          )}
          {canEditData && collections.length > 0 && (
            <SelectGroup>
              <SelectLabel>Collections</SelectLabel>
              {collections.map((item) => (
                <SelectItem key={item.id} value={`collection:${item.id}`}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
          {variables.length > 0 && (
            <SelectGroup>
              <SelectLabel>Variables</SelectLabel>
              {variables.map((item) => (
                <SelectItem key={item.variable.id} value={item.variable.id}>
                  {item.variable.name}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
        </SelectContent>
      </Select>
      {fill && variable && (
        <>
          {canEditData && variable.variable.source.type === 'query' && (
            <Button asChild size='sm' variant='outline' onClick={onClose}>
              <Link
                to='.'
                resetScroll={false}
                search={(previous) => ({
                  ...previous,
                  queryVariable: variable.variable.id,
                })}
              >
                Filter, sort, or edit query
              </Link>
            </Button>
          )}
          <FillList
            node={node}
            list={fill.list}
            onChange={(list) =>
              commit(setCopyList(document, node.id, component, list))
            }
          />
          {component.props.length > 0 && (
            <fieldset className='grid gap-2 border-t pt-2'>
              <legend className='pr-2 font-medium'>Field mapping</legend>
              {component.props.map((prop) => (
                <FilledProp
                  key={prop.id}
                  component={component}
                  prop={prop}
                  variable={variable}
                  value={fill.props[prop.id]}
                  onChange={(column) =>
                    commit(setFilledProp(document, node.id, prop.id, column))
                  }
                />
              ))}
            </fieldset>
          )}
        </>
      )}
      <NewVariableLink onClick={onClose} />
    </>
  );
}

/** Select values of columns are prefixed, so no column's name is taken. */
const columnPrefix = 'column:';

/** The column that gives one prop its value, and how a text shows it. */
function FilledProp({
  component,
  prop,
  variable,
  value,
  onChange,
}: {
  component: Pick<Component, 'design'>;
  prop: ComponentProp;
  variable: LinkableVariable;
  value: ComponentFill['props'][string] | undefined;
  onChange: (value: ComponentFill['props'][string] | undefined) => void;
}) {
  const elements = usePageElements();
  const columns = fittingColumns(component, prop, variable.columns, elements);
  const column = columns.find((item) => item.key === value?.column);

  return (
    <ActionRow isSmall>
      <ActionRowTitle>
        <span title={prop.name}>{prop.name}</span>
      </ActionRowTitle>
      <ActionRowAction>
        <Select
          value={value ? `${columnPrefix}${value.column}` : ''}
          onValueChange={(key) =>
            onChange(
              key === 'own'
                ? undefined
                : { column: key.slice(columnPrefix.length) },
            )
          }
        >
          <SelectTrigger
            size='sm'
            aria-label={`${prop.name} from`}
            className='min-w-0 flex-1 text-xs'
          >
            <SelectValue placeholder='Own value' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='own'>Own value</SelectItem>
            {value && !column && (
              <SelectItem value={`${columnPrefix}${value.column}`}>
                Missing column
              </SelectItem>
            )}
            {columns.map((item) => (
              <SelectItem key={item.key} value={`${columnPrefix}${item.key}`}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {propBindingSlots(component.design, prop).includes('text') &&
          value &&
          column?.type !== 'image' && (
            <Popover>
              <PopoverTrigger asChild>
                <BarButton label={`Format ${prop.name}`}>
                  <SlidersHorizontal />
                </BarButton>
              </PopoverTrigger>
              <PopoverContent
                side='right'
                align='start'
                className='w-56 gap-2 p-3'
              >
                <PopoverHeader>
                  <PopoverTitle className='text-xs'>{prop.name}</PopoverTitle>
                </PopoverHeader>
                <ValueDisplayInput
                  value={value.display}
                  type={column?.type}
                  onChange={(display) => onChange({ ...value, display })}
                />
              </PopoverContent>
            </Popover>
          )}
      </ActionRowAction>
    </ActionRow>
  );
}
