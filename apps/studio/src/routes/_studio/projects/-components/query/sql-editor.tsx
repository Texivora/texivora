import type {
  Completion,
  CompletionContext,
  CompletionResult,
} from '@codemirror/autocomplete';
import { SQLite, type SQLNamespace, sql } from '@codemirror/lang-sql';
import { type Diagnostic, linter } from '@codemirror/lint';
import { EditorView } from '@codemirror/view';
import {
  collectionColumns,
  parseQuery,
  type QueryCollection,
  queryFunctionNames,
} from '@texivora/queries';
import CodeMirror from '@uiw/react-codemirror';
import { useMemo } from 'react';
import { useCollections } from '../../-hooks/collections';
import { useQueryEditor } from './editor';

/** The editor drawn with the Studio's colors, in light and dark. */
const studioTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '13px',
    color: 'var(--foreground)',
    backgroundColor: 'transparent',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-content': {
    fontFamily: 'var(--font-mono, ui-monospace, monospace)',
    caretColor: 'var(--foreground)',
  },
  '.cm-gutters': {
    color: 'var(--muted-foreground)',
    backgroundColor: 'transparent',
    borderRight: '1px solid var(--border)',
  },
  '.cm-activeLine, .cm-activeLineGutter': {
    backgroundColor: 'color-mix(in oklab, var(--accent) 60%, transparent)',
  },
  '.cm-tooltip': {
    color: 'var(--popover-foreground)',
    backgroundColor: 'var(--popover)',
    border: '1px solid var(--border)',
    borderRadius: '0.375rem',
  },
});

const functionOptions: Completion[] = queryFunctionNames.map((name) => ({
  label: name,
  type: 'function',
  apply: `${name}(`,
}));

/** The project's collections and their columns, as SQL names them. */
function schemaOf(collections: readonly QueryCollection[]): SQLNamespace {
  return Object.fromEntries(
    collections.map((collection) => [
      collection.slug,
      collectionColumns(collection).map((column) => ({
        label: column.name,
        type: 'property',
        detail: column.type,
      })),
    ]),
  );
}

/** Lines the parser rejects, marked where it stopped. */
function lintWith(collections: readonly QueryCollection[]) {
  return linter(
    (view): Diagnostic[] => {
      const text = view.state.doc.toString();

      if (text.trim() === '') {
        return [];
      }

      const { problem } = parseQuery(text, collections);

      if (!problem) {
        return [];
      }

      const from = Math.min(problem.from, text.length);

      return [
        {
          from,
          to: Math.min(Math.max(problem.to, from), text.length),
          severity: 'error',
          message: problem.message,
        },
      ];
    },
    { delay: 300 },
  );
}

/** The SQL tab: the query as text, completed and checked as it is typed. */
export function SqlEditor() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const parameterNames = editor.parameters.map((parameter) => parameter.name);
  const parameterKey = parameterNames.join(',');

  const extensions = useMemo(() => {
    // Allowed functions and the query's parameters, besides the keywords
    // and schema the SQL language completes.
    function complete(context: CompletionContext): CompletionResult | null {
      const parameter = context.matchBefore(/:\w*/);

      if (parameter) {
        return {
          from: parameter.from,
          options: parameterKey
            .split(',')
            .filter(Boolean)
            .map((name) => ({ label: `:${name}`, type: 'variable' })),
          validFor: /^:\w*$/,
        };
      }

      const word = context.matchBefore(/\w+/);

      if (!word || (word.from === word.to && !context.explicit)) {
        return null;
      }

      return { from: word.from, options: functionOptions, validFor: /^\w*$/ };
    }

    return [
      sql({
        dialect: SQLite,
        schema: schemaOf(collections),
        upperCaseKeywords: true,
      }),
      SQLite.language.data.of({ autocomplete: complete }),
      lintWith(collections),
      studioTheme,
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': 'Query SQL' }),
    ];
  }, [collections, parameterKey]);

  return (
    <CodeMirror
      value={editor.sql}
      onChange={editor.editSql}
      extensions={extensions}
      theme='none'
      height='100%'
      placeholder='SELECT * FROM posts'
      basicSetup={{ foldGutter: false, highlightActiveLineGutter: true }}
      className='h-full min-h-0 overflow-auto'
    />
  );
}
