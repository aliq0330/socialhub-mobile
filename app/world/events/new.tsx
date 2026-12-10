import { Redirect } from 'expo-router';

import { ROUTES } from '@/core/config';

export default function Route() {
  return <Redirect href={ROUTES.eventNew} />;
}
