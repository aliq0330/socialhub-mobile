import { Redirect } from 'expo-router';

import { ROUTES } from '@/core/config';

/** `/avatar` (old links to the removed 2D editor) opens the 3D avatar creator. */
export function AvatarHomeRedirect() {
  return <Redirect href={ROUTES.avatarCreator} />;
}
