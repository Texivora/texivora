import { Button } from '@texivora/button-ui-plugin';
import { type chosenFrom, core, latexEngine } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import {
  files,
  fileTool,
  type ProjectFile,
  projectFile,
} from '@texivora/files-plugin';
import { file } from '@texivora/plugin-sdk';
import { z } from 'zod';

const engine = latexEngine.optional().meta({
  title: 'Engine',
  description:
    'pdflatex unless you choose another. Documents with fonts of their own need xelatex or lualatex.',
});

const contentTypes = ['application/x-tex', 'application/x-latex'];

/** Whether a file is a LaTeX document, by its type. */
export function isDocument({ contentType }: ProjectFile) {
  return contentTypes.includes(contentType);
}

/** Makes PDFs of the LaTeX documents of a project. */
export const latex = defineFeaturePlugin({
  name: 'LaTeX',
  about: {
    description:
      'Makes PDFs of LaTeX documents, for you beside an open .tex file and for agents in their tools.',
  },
  uses: { button: Button, core, files },
  queries: {
    documents: {
      label: 'See LaTeX documents',
      output: z.array(projectFile.pick({ id: true, name: true })),
    },
  },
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
        id: projectFile.shape.id.meta({
          title: 'Document',
          chosenFrom: {
            query: 'documents',
            value: 'id',
            label: 'name',
          } satisfies z.infer<typeof chosenFrom>,
        }),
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
      contentTypes,
      view: own.makeButton,
    }),
  ],
});
