import { drawnWith } from '../../lib/plugins';
import { inspectorSections } from './index';

const drawn = drawnWith(() => import('./sections').then(({ views }) => views));

/** The editor does this as it loads, so that no other screen loads its code. */
export const loadInspectorSections = drawn.loadOnce;

export const views = { plugin: inspectorSections, View: drawn.View };
