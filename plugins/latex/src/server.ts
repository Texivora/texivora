import { core, type LatexEngine } from '@texivora/core-plugin';
import { files } from '@texivora/files-plugin';
import {
  type ActionContext,
  defineServer,
  type OpenedFile,
} from '@texivora/plugin-sdk';
import { isDocument, latex } from './index';

type Use = ActionContext['use'];

const maximumBytes = 1_000_000;

/** What is in a document, or nothing if it is no text of a usual length. */
async function textOf(opened: OpenedFile) {
  if (opened.size === 0 || opened.size > maximumBytes) {
    return undefined;
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(
      await opened.bytes(),
    );
  } catch {
    return undefined;
  }
}

/** Lets the core make a PDF, which is there until something keeps it. */
async function pdfOf(use: Use, text: string, engine: LatexEngine = 'pdflatex') {
  const { query, openFile } = use(core);
  const { pdf } = await query('makePdf', { latex: text, engine });
  const made = await openFile(pdf);

  if (!made) {
    throw new Error('The PDF is gone.');
  }

  return new Uint8Array(await made.bytes());
}

const notText = 'This is no LaTeX document of up to 1 MB.';

const latexServer = defineServer(latex, {
  queries: {
    documents: async ({ use }) =>
      (await use(files).query('list'))
        .filter(isDocument)
        .map(({ id, name }) => ({ id, name })),
  },
  actions: {
    makePdf: async ({ use, files: own }, { source, engine }) => {
      const opened = await own.open(source);

      if (!opened) {
        throw new latex.errors.makePdf(
          'The document was not uploaded. Try again.',
        );
      }

      const text = await textOf(opened);

      if (text === undefined) {
        throw new latex.errors.makePdf(notText);
      }

      const bytes = await pdfOf(use, text, engine);

      return {
        pdf: await own.save({ bytes, contentType: 'application/pdf' }),
      };
    },
    savePdf: async ({ use }, { id, engine }) => {
      const { query, action, openFile } = use(files);
      const all = await query('list');
      const document = all.find((file) => file.id === id);
      const opened = document && (await openFile(document.content));

      if (!opened) {
        throw new latex.errors.savePdf('This file is not there any more.');
      }

      const text = await textOf(opened);

      if (text === undefined) {
        throw new latex.errors.savePdf(notText);
      }

      const bytes = await pdfOf(use, text, engine);
      const content = new Blob([bytes], { type: 'application/pdf' });
      const name = `${document.name.replace(/\.[^.]+$/, '')}.pdf`;
      const before = all.find(
        (file) => file.name.toLowerCase() === name.toLowerCase(),
      );

      if (!before) {
        const { id } = await action('upload', { name, content });

        return { id, name };
      }

      await action('replace', { id: before.id, content });

      return { id: before.id, name: before.name };
    },
  },
});

/** What the backend runs. Every project has it. */
export const server = {
  id: 'latex',
  name: 'latex',
  isBuiltIn: true,
  plugin: latex,
  server: latexServer,
  tables: {},
};
