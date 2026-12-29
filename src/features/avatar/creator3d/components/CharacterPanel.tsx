import { Image, TextInput, View } from 'react-native';

import { useT } from '@/core/i18n';

import { AVATAR_HEIGHT_CM } from '../engine/config';
import { SKIN_TONES, SKIN_TONE_IDS, type SkinToneId } from '../engine/skin';
import type { Sex } from '../engine/types';
import { sexLabel, skinToneLabel } from '../labels';
import { BUST_PICTURES } from '../pictures';
import { MAX_NAME_LENGTH } from '../store/creatorLocal';

import { CardRing, CreatorText, HEAVY, Press, SwatchRow, creatorInput, useCreatorColors } from './creatorUi';

const BODIES: readonly Sex[] = ['female', 'male'];

/** The tone the bodies are painted in: choosing it stores nothing. */
const PAINTED_TONE: SkinToneId = 'peach';

interface Props {
  sex: Sex;
  skinTone: SkinToneId | undefined;
  name: string;
  width: number;
  onSex: (sex: Sex) => void;
  onSkin: (tone: SkinToneId | null) => void;
  onName: (name: string) => void;
}

/** "Karakter": the woman or the man, the colour of the skin, and the character's name. */
export function CharacterPanel({ sex, skinTone, name, width, onSex, onSkin, onName }: Props) {
  const t = useT();
  const c = useCreatorColors();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 20 }}>
        {BODIES.map((id) => (
          <Press
            key={id}
            label={`${sexLabel(id)}, ${t('avatarCreator.ui.cm', { cm: AVATAR_HEIGHT_CM[id] })}`}
            selected={sex === id}
            onPress={() => onSex(id)}
            style={{ flex: 1, height: 104, borderRadius: 24, overflow: 'hidden', backgroundColor: c.well }}
          >
            <Image source={BUST_PICTURES[id]} style={{ position: 'absolute', right: -8, bottom: 0, width: 108, height: 108, opacity: sex === id ? 1 : 0.6 }} />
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
      <SwatchRow
        title={t('avatarCreator.ui.skinTone')}
        width={width}
        chosen={skinTone ?? PAINTED_TONE}
        swatches={SKIN_TONE_IDS.map((id) => ({ id, label: skinToneLabel(id), colors: [SKIN_TONES[id]] as const }))}
        onPick={(id) => onSkin(id === PAINTED_TONE ? null : (id as SkinToneId))}
      />
      <View style={{ height: 52, marginHorizontal: 20, paddingHorizontal: 18, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.well }}>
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
