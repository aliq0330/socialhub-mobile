import { Stack } from 'expo-router';

import { useStackScreenOptions } from '@/core/navigation';
import { AvatarEditorProvider } from '@/features';

/** All avatar screens share one editor state, so going back and forth between steps loses nothing. */
export default function AvatarLayout() {
  const screenOptions = useStackScreenOptions();
  return (
    <AvatarEditorProvider>
      <Stack screenOptions={screenOptions}>
        <Stack.Screen name="index" options={{ title: 'Avatar' }} />
        <Stack.Screen name="type" options={{ title: 'Character' }} />
        <Stack.Screen name="body" options={{ title: 'Appearance' }} />
        <Stack.Screen name="face" options={{ title: 'Hair & face' }} />
        <Stack.Screen name="wardrobe" options={{ title: 'Wardrobe' }} />
        <Stack.Screen name="colors" options={{ title: 'Colours & accessories' }} />
        <Stack.Screen name="preview" options={{ title: 'Preview' }} />
        <Stack.Screen name="save" options={{ title: 'Save' }} />
        <Stack.Screen name="looks" options={{ title: 'Saved looks' }} />
        <Stack.Screen name="edit" options={{ title: 'Edit avatar' }} />
      </Stack>
    </AvatarEditorProvider>
  );
}
