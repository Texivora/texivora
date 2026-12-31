import { WorkerEntrypoint } from 'cloudflare:workers';
import type { Engine, LatexContainer, Result } from './container';

export { LatexContainer } from './container';

interface Env {
  CONTAINER: DurableObjectNamespace<LatexContainer>;
}

/** What Studio asks through its service binding. */
export default class Latex extends WorkerEntrypoint<Env> {
  /** Makes a PDF of a document, in a container that is only for that one. */
  async makePdf(document: { source: string; engine: Engine }): Promise<Result> {
    const { CONTAINER } = this.env;

    return CONTAINER.get(CONTAINER.newUniqueId()).makePdf(
      document.source,
      document.engine,
    );
  }
}
