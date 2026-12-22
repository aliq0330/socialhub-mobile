import { withModuleGate, type FeatureModule } from '@/core/modules';
import { withGameLook } from '@/core/theme';

import { okeyLook } from './look';
import { manifest } from './manifest';
import { OkeyLobbyScreen as OkeyLobbyScreenBase } from './screens/OkeyLobbyScreen';
import { OkeyTableScreen as OkeyTableScreenBase } from './screens/OkeyTableScreen';

export const okeyModule: FeatureModule = { manifest };

export const OkeyLobbyScreen = withModuleGate(manifest.id, withGameLook(okeyLook, OkeyLobbyScreenBase));
export const OkeyTableScreen = withModuleGate(manifest.id, withGameLook(okeyLook, OkeyTableScreenBase));

export { useOkeyWaiting } from './hooks/useOkeyWaiting';
