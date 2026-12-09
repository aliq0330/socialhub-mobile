import { TopDownRenderer } from '../components/TopDownRenderer';

import { registerWorldRenderer } from './rendererRegistry';
import { threeWorldRenderer } from './threeWorldRenderer';
import { translate } from '../../../core/i18n/translate.ts';

registerWorldRenderer({ id: 'topdown-2d', get label() { return translate('multiplayer.index.text2DTopDown'); }, kind: '2d', probe: () => ({ available: true }), Component: TopDownRenderer });
registerWorldRenderer(threeWorldRenderer);

export * from './rendererRegistry';
