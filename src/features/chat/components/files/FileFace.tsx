import { Platform, View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useTheme, withAlpha } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';

import { fileSize } from '../../domain/files';
import type { Attachment } from '../../types';

/** A file that cannot be drawn on this phone: its name and size, and the way out of the app. */
export function FileFace({ file, onShare, note }: { file: Attachment; onShare(): void; note?: string }) {
  const t = useT();
  const { colors } = useTheme();
  const size = fileSize(file.size);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
      <View style={{ width: 96, height: 96, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.onPhoto, 0.14) }}>
        <Icon name="document" size={42} color={colors.onPhoto} />
      </View>
      <Text variant="bodyStrong" numberOfLines={3} style={{ color: colors.onPhoto, textAlign: 'center' }}>{file.name}</Text>
      <Text variant="caption" style={{ color: withAlpha(colors.onPhoto, 0.72), textAlign: 'center' }}>{`${formatNumber(size.value)} ${size.unit}`}</Text>
      <Text variant="caption" style={{ color: withAlpha(colors.onPhoto, 0.72), textAlign: 'center' }}>{note ?? t('messages.files.noPreview')}</Text>
      <Button label={Platform.OS === 'ios' ? t('messages.files.share') : t('messages.files.openOutside')} icon="share" onPress={onShare} />
    </View>
  );
}
