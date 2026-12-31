import { DurableObject } from 'cloudflare:workers';
import { problemIn } from './problem';

export type Engine = 'pdflatex' | 'xelatex' | 'lualatex';

/** The PDF, or a sentence for people on why there is none. */
export type Result = { pdf: ArrayBuffer } | { problem: string };

const idleMilliseconds = 2 * 60 * 1000;
/** The users in the image. One document can't read what is of another user. */
const users = ['latex1', 'latex2', 'latex3', 'latex4'];
const tooLarge = 4;
const tookTooLong = 124;

/**
 * The container of one workspace, so that documents of others are never in it.
 * It starts with the first document, and stops when none came for a while.
 */
export class LatexContainer extends DurableObject<object> {
  #free = [...users];

  constructor(state: DurableObjectState, env: object) {
    super(state, env);

    // The timeout is forgotten when this object restarts, such as by a deploy.
    if (state.container?.running) {
      void state.blockConcurrencyWhile(() => this.#stopWhenIdle());
    }
  }

  async #stopWhenIdle() {
    await this.ctx.container?.setInactivityTimeout(idleMilliseconds);
  }

  async #start() {
    const { container } = this.ctx;
    const image = container?.images['base'];

    if (!container || !image) {
      throw new Error('This Worker has no container.');
    }

    if (!container.running) {
      container.start({
        image,
        instance: 'standard-1',
        // Nobody has checked the documents, so they reach nothing.
        enableInternet: false,
      });
      this.ctx.waitUntil(
        container.monitor().catch((error: unknown) => {
          console.error('The LaTeX container failed', error);
        }),
      );
      await this.#stopWhenIdle();
    }

    return container;
  }

  async makePdf(source: string, engine: Engine): Promise<Result> {
    const user = this.#free.shift();

    if (!user) {
      return { problem: 'Other PDFs are being made. Try again in a minute.' };
    }

    try {
      const container = await this.#start();
      const process = await container.exec(['make-pdf', engine], {
        user,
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
      this.#free.push(user);
    }
  }
}
