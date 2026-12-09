import { TopDownRenderer } from '../components/TopDownRenderer';

import { registerWorldRenderer } from './rendererRegistry';
import { threeWorldRenderer } from './threeWorldRenderer';

registerWorldRenderer({ id: 'topdown-2d', label: '2D top-down', kind: '2d', probe: () => ({ available: true }), Component: TopDownRenderer });
registerWorldRenderer(threeWorldRenderer);

export * from './rendererRegistry';
