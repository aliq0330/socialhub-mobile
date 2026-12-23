import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { ChatGroundProvider, useTheme } from '@/core/theme';
import { Button, Icon, Notice, Sheet, Text } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { CHAT_GROUNDS, CHAT_PATTERNS, lookValue, parseLook, type ChatGround, type ChatLook, type ChatPattern } from '../domain/chatLook';
import { useSaveLook } from '../hooks/chatQueries';
import { ChatWall } from './ChatWall';

const PREVIEW = 132;
const TILE_W = 72;
const TILE_H = 88;

/** Colours and patterns for one chat, shown on a small piece of it before they are kept. */
export function ChatLookSheet({ conversationId, look, visible, onClose }: { conversationId: string; look: string | null; visible: boolean; onClose(): void }) {
  const t = useT();
  return (
    <Sheet scroll visible={visible} title={t('messages.look.title')} onClose={onClose}>
      {/* Mounted with the sheet: it opens on what is kept, also after a try that was not saved. */}
      <Picker conversationId={conversationId} look={look} onDone={onClose} />
    </Sheet>
  );
}

/** Two messages as they will look; inside the ground's own colours. */
function Preview({ look, width }: { look: ChatLook; width: number }) {
  const t = useT();
  const { colors, radius } = useTheme();
  return (
    <View style={{ height: PREVIEW, borderRadius: radius.xl, overflow: 'hidden', padding: 14, gap: 8, justifyContent: 'center' }}>
      <ChatWall look={look} width={width} height={PREVIEW} zoom={0.8} />
      <View style={{ alignSelf: 'flex-start', maxWidth: '80%', paddingHorizontal: 15, paddingVertical: 11, borderRadius: 22, borderBottomLeftRadius: 6, backgroundColor: colors.surface }}>
        <Text variant="body">{t('messages.look.sampleTheirs')}</Text>
      </View>
      <View style={{ alignSelf: 'flex-end', maxWidth: '80%', paddingHorizontal: 15, paddingVertical: 11, borderRadius: 22, borderBottomRightRadius: 6, backgroundColor: colors.primary }}>
        <Text variant="body" tone="onPrimary">{t('messages.look.sampleMine')}</Text>
      </View>
    </View>
  );
}

function Picker({ conversationId, look, onDone }: { conversationId: string; look: string | null; onDone(): void }) {
  const t = useT();
  const { colors } = useTheme();
  const save = useSaveLook(conversationId);
  const [pick, setPick] = useState(() => parseLook(look));
  const [width, setWidth] = useState(0);
  const grounds: Record<ChatGround, string> = { violet: t('messages.look.violet'), ocean: t('messages.look.ocean'), forest: t('messages.look.forest'), rose: t('messages.look.rose'), amber: t('messages.look.amber'), night: t('messages.look.night') };
  const patterns: Record<ChatPattern, string> = { none: t('messages.look.none'), mix: t('messages.look.mix'), games: t('messages.look.games'), space: t('messages.look.space'), love: t('messages.look.love'), cafe: t('messages.look.cafe'), home: t('messages.look.home') };
  const changed = lookValue(pick) !== lookValue(parseLook(look));
  const choose = (part: Partial<typeof pick>) => {
    tapFeedback();
    setPick((cur) => ({ ...cur, ...part }));
  };

  return (
    <View style={{ gap: 14 }}>
      <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        <ChatGroundProvider ground={pick.ground}>
          <Preview look={pick} width={width} />
        </ChatGroundProvider>
      </View>

      <View style={{ gap: 8 }}>
        <Text variant="captionStrong" tone="secondary">{t('messages.look.colour')}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('messages.look.colour')} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {CHAT_GROUNDS.map((id) => {
            const on = pick.ground === id;
            return (
              <Pressable key={id} accessibilityRole="radio" accessibilityLabel={grounds[id]} accessibilityState={{ checked: on }} onPress={() => choose({ ground: id })} style={{ width: 48, height: 48, borderRadius: 24, padding: 3, borderWidth: 2.5, borderColor: on ? colors.primaryInk : 'transparent' }}>
                <LinearGradient colors={[colors.chatGrounds[id][0], colors.chatGrounds[id][1]]} style={{ flex: 1, borderRadius: 20, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Icon name="check" size={18} color={colors.text} /> : null}
                </LinearGradient>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Text variant="captionStrong" tone="secondary">{t('messages.look.pattern')}</Text>
        {/* One row that is cut off at the edge: the preview above and the button below stay in sight on a small phone. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={t('messages.look.pattern')} contentContainerStyle={{ gap: 10 }}>
          {CHAT_PATTERNS.map((id) => {
            const on = pick.pattern === id;
            return (
              <Pressable key={id} accessibilityRole="radio" accessibilityLabel={patterns[id]} accessibilityState={{ checked: on }} onPress={() => choose({ pattern: id })} style={{ width: TILE_W, gap: 5, alignItems: 'center' }}>
                <View style={{ width: TILE_W, height: TILE_H, borderRadius: 18, overflow: 'hidden' }}>
                  <ChatWall look={{ ground: pick.ground, pattern: id }} width={TILE_W} height={TILE_H} zoom={0.55} faint={0.3} />
                  <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 18, borderWidth: on ? 3 : 1, borderColor: on ? colors.primaryInk : colors.border }} />
                </View>
                <Text variant="caption" numberOfLines={1} tone={on ? 'primary' : 'secondary'}>{patterns[id]}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <Text variant="caption" tone="secondary">{t('messages.look.onlyYou')}</Text>
      {save.isError ? <Notice tone="error" message={save.error.message} /> : null}
      <Button label={t('messages.look.save')} disabled={!changed} loading={save.isPending} onPress={() => save.mutate(lookValue(pick), { onSuccess: onDone })} />
    </View>
  );
}
