import { DurableObject } from 'cloudflare:workers';
import { problemIn } from './problem';

export type Engine = 'pdflatex' | 'xelatex' | 'lualatex';

/** The PDF, or a sentence for people on why there is none. */
export type Result = { pdf: ArrayBuffer } | { problem: string };

const tooLarge = 4;
const tookTooLong = 124;

/**
 * The container of one document. It is never used for another, as a user of the
 * container is no boundary: what Cloudflare runs in it has the rights of root.
 */
export class LatexContainer extends DurableObject<object> {
  #start() {
    const { container } = this.ctx;
    const image = container?.images['base'];

    if (!container || !image) {
      throw new Error('This Worker has no container.');
    }

    if (container.running) {
      throw new Error('This container has a document already.');
    }

    container.start({
      image,
      instance: 'standard-1',
      // Nobody has checked the document, so it reaches nothing.
      enableInternet: false,
    });
    this.ctx.waitUntil(
      container.monitor().catch((error: unknown) => {
        console.error('The LaTeX container failed', error);
      }),
    );

    return container;
  }

  async makePdf(source: string, engine: Engine): Promise<Result> {
    const container = this.#start();

    try {
      const process = await container.exec(['make-pdf', engine], {
        stdin: new Blob([source]).stream(),
      });
      const { exitCode, stdout, stderr } = await process.output();

      if (exitCode === tookTooLong) {
        return { problem: 'It took LaTeX too long to make a PDF of it.' };
      }

      if (exitCode === tooLarge) {
        return { problem: 'The PDF is larger than 20 MB.' };
      }

      if (exitCode === 1) {
        return { problem: problemIn(new TextDecoder().decode(stderr)) };
      }

      if (exitCode !== 0) {
        throw new Error(`make-pdf ended with ${exitCode}`);
      }

      return { pdf: stdout };
    } finally {
      await container.destroy();
    }
  }
}
