import { Button } from '@texivora/button-ui-plugin';
import { core, latexEngine } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { files, fileTool } from '@texivora/files-plugin';
import { file } from '@texivora/plugin-sdk';
import { z } from 'zod';

const engine = latexEngine.optional().meta({
  title: 'Engine',
  description:
    'pdflatex unless you choose another. Documents with fonts of their own need xelatex or lualatex.',
});

/** Makes PDFs of the LaTeX documents of a project. */
export const latex = defineFeaturePlugin({
  name: 'LaTeX',
  about: {
    description:
      'Makes PDFs of LaTeX documents, for you beside an open .tex file and for agents in their tools.',
  },
  uses: { button: Button, core, files },
  actions: {
    /**
     * Keeps nothing, so a tool can put the PDF where it wants in a later step.
     * It is an action, as a query can't give a file that it made.
     */
    makePdf: {
      label: 'Make PDFs',
      input: z.strictObject({ source: file(), engine }),
      output: z.strictObject({ pdf: file() }),
    },
    savePdf: {
      label: 'Make PDFs of files',
      input: z.strictObject({
        id: files.queries.read.input.shape.id,
        engine,
      }),
      /** The PDF, which has the name of the document. */
      output: z.strictObject({ id: z.string(), name: z.string() }),
    },
  },
  components: {
    makeButton: { props: fileTool },
  },
  contributes: ({ files }, own) => [
    files.tools.add({
      key: 'makePdf',
      needs: own.savePdf,
      contentTypes: ['application/x-tex', 'application/x-latex'],
      view: own.makeButton,
    }),
  ],
});
