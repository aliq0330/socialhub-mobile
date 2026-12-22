import { withModuleGate, type FeatureModule } from '@/core/modules';

import { manifest } from './manifest';
import { OkeyLobbyScreen as OkeyLobbyScreenBase } from './screens/OkeyLobbyScreen';
import { OkeyTableScreen as OkeyTableScreenBase } from './screens/OkeyTableScreen';

export const okeyModule: FeatureModule = { manifest };

export const OkeyLobbyScreen = withModuleGate(manifest.id, OkeyLobbyScreenBase);
export const OkeyTableScreen = withModuleGate(manifest.id, OkeyTableScreenBase);

export { useOkeyWaiting } from './hooks/useOkeyWaiting';
