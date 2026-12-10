import { Redirect, useLocalSearchParams } from 'expo-router';

import { ROUTES } from '@/core/config';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={id ? ROUTES.event(id) : ROUTES.events} />;
}
