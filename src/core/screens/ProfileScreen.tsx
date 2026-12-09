import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { demoUser } from '@/core/mock/currentUser';
import { useContributions } from '@/core/modules';
import { useStyles, type Theme } from '@/core/theme';
import { Avatar, Badge, Button, Card, Screen, Text } from '@/shared/components';

const createStyles = (t: Theme) => ({
  header: { alignItems: 'center' as const, gap: t.spacing.sm, paddingVertical: t.spacing.sm },
  center: { textAlign: 'center' as const },
});

export function ProfileScreen() {
  const styles = useStyles(createStyles);
  const sections = useContributions('profileSections');

  return (
    <Screen safeTop>
      <Card>
        <View style={styles.header}>
          <Avatar name={demoUser.displayName} size={88} />
          <Text variant="title">{demoUser.displayName}</Text>
          <Text variant="body" tone="secondary">
            @{demoUser.handle}
          </Text>
          <Text variant="body" tone="secondary" style={styles.center}>
            {demoUser.bio}
          </Text>
          <Badge label="Demo profile · sign-in not available yet" icon="flask-outline" />
        </View>
        <Button
          label="Settings"
          icon="settings-outline"
          variant="secondary"
          fullWidth
          onPress={() => router.push(ROUTES.settings)}
        />
      </Card>

      {sections.map(({ id, component: Section }) => (
        <Section key={id} />
      ))}
    </Screen>
  );
}
