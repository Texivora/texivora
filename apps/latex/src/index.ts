import { WorkerEntrypoint } from 'cloudflare:workers';
import type { Engine, LatexContainer, Result } from './container';

export { LatexContainer } from './container';

interface Env {
  CONTAINER: DurableObjectNamespace<LatexContainer>;
}

/** What Studio asks through its service binding. */
export default class Latex extends WorkerEntrypoint<Env> {
  /**
   * Makes a PDF of a document. Whoever asks has checked that the person can use
   * the workspace, which decides the container.
   */
  async makePdf(document: {
    workspaceId: string;
    source: string;
    engine: Engine;
  }): Promise<Result> {
    return this.env.CONTAINER.getByName(document.workspaceId).makePdf(
      document.source,
      document.engine,
    );
  }
}
