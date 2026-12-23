import { ScrollView } from 'react-native';

import { useLanguage, useT } from '@/core/i18n';
import { Sheet, Text } from '@/shared/components';

import { TemplateGrid } from './TemplateGrid';

/** Another design in place of this one. The old one stays in undo and in the kept versions. */
export function TemplateSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (id: string) => void }) {
  const t = useT();
  useLanguage();
  return (
    <Sheet visible={visible} title={t('homes.hub.otherDesign')} onClose={onClose}>
      <Text tone="secondary">{t('homes.hub.otherNote')}</Text>
      <ScrollView>
        <TemplateGrid
          onPick={(id) => {
            onClose();
            onPick(id);
          }}
        />
      </ScrollView>
    </Sheet>
  );
}
