import { useMemo } from 'react';
import { Linking, SectionList, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { ListRow, Text } from '@/shared/components';
import data from '../credits.data.json'; // written by tools/venues/credits.mjs

type Credit = readonly [title: string, author: string, licence: 'by' | 'by3' | 'cc0', url: string];
const CREDITS = data as unknown as Record<'models' | 'surfaces' | 'paintings' | 'media', Credit[]>;

/** Who made the music, films, models, surfaces and paintings of the 3D venues (CC BY asks for the names where people can see them). Long, so it is a virtual list. */
export function CreditsScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const sections = useMemo(
    () => [
      { key: 'media', title: t('multiplayer.credits.media'), data: CREDITS.media },
      { key: 'models', title: t('multiplayer.credits.models'), data: CREDITS.models },
      { key: 'surfaces', title: t('multiplayer.credits.surfaces'), data: CREDITS.surfaces },
      { key: 'paintings', title: t('multiplayer.credits.paintings'), data: CREDITS.paintings },
    ],
    [t],
  );
  return (
    <SectionList
      style={styles.root}
      contentContainerStyle={styles.content}
      sections={sections}
      keyExtractor={(c) => c[3]}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={<Text tone="secondary">{t('multiplayer.credits.intro')}</Text>}
      ListFooterComponent={
        <Text variant="caption" tone="muted" style={styles.head}>
          {t('multiplayer.credits.trees')}
        </Text>
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.head}>
          <Text variant="subheading">{section.title}</Text>
        </View>
      )}
      renderItem={({ item: [title, author, licence, url] }) => (
        <ListRow title={title} subtitle={`${author} · ${licence === 'by' ? 'CC BY 4.0' : licence === 'by3' ? 'CC BY 3.0' : t('multiplayer.credits.publicDomain')}`} onPress={() => void Linking.openURL(url)} />
      )}
    />
  );
}

const createStyles = ({ colors }: Theme) => ({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingBottom: 48 },
  head: { marginTop: 24, marginBottom: 8 },
});
