import { stepTitle } from '@texivora/queries';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { Spinner } from '@texivora/ui/components/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
} from '@texivora/ui/components/table';
import { cn } from '@texivora/ui/lib/utils';
import { TriangleAlert } from 'lucide-react';
import type { ComponentProps } from 'react';
import { useItemEnvironment } from '../../-hooks/item-environment';
import { useQueryEditor } from './editor';
import { InputSource } from './input-source';

const rowFormat = new Intl.NumberFormat('en-US');

/** A link's address, from the JSON it is stored as. */
function linkAddress(text: string) {
  try {
    const link: unknown = JSON.parse(text);

    return typeof link === 'object' &&
      link !== null &&
      'url' in link &&
      typeof link.url === 'string'
      ? link.url
      : text;
  } catch {
    return text;
  }
}

/** A value as a cell shows it: yes or no, a link's address, or text. */
function cellText(value: string | number | boolean, type: string | undefined) {
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (type === 'link' && typeof value === 'string') {
    return linkAddress(value);
  }

  return String(value);
}

/** The bar above the results: what they show, and the inputs to try. */
export function ResultsBar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-11 shrink-0 flex-wrap items-center gap-3 border-b px-4 py-1.5 text-sm',
        className,
      )}
      {...props}
    />
  );
}

/** A value to try each of the query's parameters with. */
function ParameterInputs() {
  const editor = useQueryEditor();

  return editor.parameters.map((parameter) => {
    const id = `query-parameter-${parameter.name}`;

    return (
      <div key={parameter.name} className='flex items-center gap-1.5'>
        <Label htmlFor={id} className='font-mono text-xs'>
          :{parameter.name}
        </Label>
        <Input
          id={id}
          value={editor.values[parameter.name] ?? ''}
          placeholder={parameter.type}
          maxLength={1000}
          className='h-7 w-32'
          onChange={(event) =>
            editor.setValue(parameter.name, event.currentTarget.value)
          }
        />
        <InputSource name={parameter.name} />
      </div>
    );
  });
}

/**
 * The rows the query returns on development data, or those at the selected
 * step. Through an error the last rows that ran stay, below what went wrong.
 */
export function QueryResults() {
  const environment = useItemEnvironment();
  const editor = useQueryEditor();
  const result = editor.result;

  return (
    <section
      aria-label='Results'
      className='flex h-full min-h-0 flex-col overflow-hidden'
    >
      <ResultsBar>
        <h3 className='font-medium'>
          {editor.shown ? `Rows after ${stepTitle(editor.shown)}` : 'Results'}
        </h3>
        {result && (
          <span className='text-muted-foreground tabular-nums'>
            {result.truncated ? 'First ' : ''}
            {rowFormat.format(result.rows.length)}{' '}
            {result.rows.length === 1 ? 'row' : 'rows'}
          </span>
        )}
        {editor.loading && <Spinner aria-label='Running the query' />}
        <div className='ml-auto flex flex-wrap items-center gap-3'>
          <ParameterInputs />
        </div>
      </ResultsBar>
      {editor.failure && result && (
        <p
          role='alert'
          className='flex shrink-0 items-start gap-2 border-b bg-destructive/5 px-4 py-2 text-sm text-destructive'
        >
          <TriangleAlert className='mt-0.5 size-4 shrink-0' />
          <span>
            {editor.failure}
            {result && (
              <span className='text-muted-foreground'>
                {' '}
                The last rows that ran are shown.
              </span>
            )}
          </span>
        </p>
      )}
      {result ? (
        <TableContainer className='flex min-h-0 flex-1 flex-col'>
          <Table className='shrink-0'>
            <TableHeader className='sticky top-0 bg-background'>
              <TableRow>
                {result.columns.map((column) => (
                  <TableHead key={column.key} title={column.type}>
                    {column.name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((row, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own.
                <TableRow key={index}>
                  {row.map((value, column) => (
                    <TableCell
                      key={result.columns[column]?.key ?? column}
                      className='max-w-80 truncate'
                    >
                      {value === null ? (
                        <span className='text-muted-foreground'>—</span>
                      ) : (
                        cellText(value, result.columns[column]?.type)
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {result.rows.length === 0 && (
            <TableState>No rows match this query.</TableState>
          )}
        </TableContainer>
      ) : (
        <TableState role={editor.failure ? 'alert' : 'status'}>
          {editor.failure ??
            (editor.sql.trim() === ''
              ? `Rows from ${environment} data show here.`
              : 'No rows yet.')}
        </TableState>
      )}
    </section>
  );
}
