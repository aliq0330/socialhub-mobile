import { Image, TextInput, View } from 'react-native';

import { useT } from '@/core/i18n';

import { AVATAR_HEIGHT_CM } from '../engine/config';
import type { Sex } from '../engine/types';
import { sexLabel } from '../labels';
import { BUST_PICTURES } from '../pictures';
import { MAX_NAME_LENGTH } from '../store/creatorLocal';

import { CardRing, CreatorText, HEAVY, Press, creatorInput, useCreatorColors } from './creatorUi';

const BODIES: readonly Sex[] = ['female', 'male'];

/** "Karakter": the woman or the man, and the character's name. */
export function CharacterPanel({ sex, name, onSex, onName }: { sex: Sex; name: string; onSex: (sex: Sex) => void; onName: (name: string) => void }) {
  const t = useT();
  const c = useCreatorColors();
  return (
    <View style={{ paddingHorizontal: 20, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {BODIES.map((id) => (
          <Press
            key={id}
            label={`${sexLabel(id)}, ${t('avatarCreator.ui.cm', { cm: AVATAR_HEIGHT_CM[id] })}`}
            selected={sex === id}
            onPress={() => onSex(id)}
            style={{ flex: 1, height: 140, borderRadius: 24, overflow: 'hidden', backgroundColor: c.well }}
          >
            <Image source={BUST_PICTURES[id]} style={{ position: 'absolute', right: -14, bottom: 0, width: 126, height: 126, opacity: sex === id ? 1 : 0.6 }} />
            <View style={{ position: 'absolute', left: 16, top: 14, gap: 1 }}>
              <CreatorText size={17} weight={HEAVY}>
                {sexLabel(id)}
              </CreatorText>
              <CreatorText size={13} color={c.text2}>
                {t('avatarCreator.ui.cm', { cm: AVATAR_HEIGHT_CM[id] })}
              </CreatorText>
            </View>
            <CardRing on={sex === id} radius={24} />
          </Press>
        ))}
      </View>
      <View style={{ height: 56, paddingHorizontal: 18, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.well }}>
        <CreatorText size={13} color={c.text2} numberOfLines={1}>
          {t('avatarCreator.ui.nameLabel')}
        </CreatorText>
        <TextInput
          value={name}
          onChangeText={onName}
          maxLength={MAX_NAME_LENGTH}
          placeholder={t('avatarCreator.ui.namePlaceholder')}
          placeholderTextColor={c.text2}
          accessibilityLabel={t('avatarCreator.ui.nameLabel')}
          returnKeyType="done"
          autoCorrect={false}
          maxFontSizeMultiplier={1.15}
          style={[creatorInput(17, '600'), { flex: 1, minWidth: 0, height: 44, padding: 0, textAlign: 'right', color: c.text }]}
        />
      </View>
    </View>
  );
}
