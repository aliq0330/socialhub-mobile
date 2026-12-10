import { Redirect } from 'expo-router';

import { ROUTES } from '@/core/config';

/** Events moved to the events module (Phase 6); old links keep working. */
export default function Route() {
  return <Redirect href={ROUTES.events} />;
}
