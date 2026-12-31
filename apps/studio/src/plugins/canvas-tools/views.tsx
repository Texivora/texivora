import { drawnWith } from '../../lib/plugins';
import { canvasTools } from './index';

const View = drawnWith(() => import('./tools').then(({ views }) => views));

/** The editor does this as it loads, so that no other screen loads its code. */
export const loadCanvasTools = View.preload;

export const views = { plugin: canvasTools, View };
