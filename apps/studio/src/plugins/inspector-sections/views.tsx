import { drawnWith } from '../../lib/plugins';
import { inspectorSections } from './index';

const View = drawnWith(() => import('./sections').then(({ views }) => views));

/** The editor does this as it loads, so that no other screen loads its code. */
export const loadInspectorSections = View.preload;

export const views = { plugin: inspectorSections, View };
