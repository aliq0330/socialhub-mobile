import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { Text } from '@/shared/components';

import type { Attachment } from '../../types';
import { attachmentKey } from '../../hooks/useAttachmentUrls';
import { FileFace } from './FileFace';

/** Longer texts are shown up to here; the whole file is behind "share". */
const MOST = 200 * 1024;

/** A text or CSV file, written out by the app (a web view would guess its letters wrong: ş, ğ, ı). */
export function FileText({ url, file, onShare }: { url: string; file: Attachment; onShare(): void }) {
  const t = useT();
  const { colors } = useTheme();
  const text = useQuery({
    queryKey: ['chat', 'text', attachmentKey(file)],
    staleTime: Infinity,
    gcTime: 60_000,
    queryFn: async () => {
      const response = await fetch(url, file.size > MOST ? { headers: { Range: `bytes=0-${MOST - 1}` } } : undefined);
      if (!response.ok) throw new Error(String(response.status));
      return (await response.text()).replace(/^\uFEFF/, '').slice(0, MOST);
    },
  });
  if (text.isError) return <FileFace file={file} onShare={onShare} note={t('messages.files.failed')} />;
  if (text.isPending) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.onPhoto} /></View>;
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
      <Text variant="bodyStrong" style={{ color: colors.onPhoto }}>{file.name}</Text>
      <Text variant="body" selectable style={{ color: colors.onPhoto }}>{text.data}</Text>
      {file.size > MOST ? <Text variant="caption" style={{ color: withAlpha(colors.onPhoto, 0.72) }}>{t('messages.files.cut')}</Text> : null}
    </ScrollView>
  );
}
