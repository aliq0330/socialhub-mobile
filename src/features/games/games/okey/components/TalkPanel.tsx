import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, { SlideInRight, SlideOutRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT, useTDynamic } from '@/core/i18n';
import { FONT_SEMIBOLD } from '@/core/theme';
import { STICKERS, StickerView, stickerForEmoji } from '@/features/chat/public';
import { Avatar, KeyboardScreen, Text } from '@/shared/components';

import type { OkeyTheme } from '../themes.ts';
import { SIGN } from './art.ts';
import { OkeyIcon, type OkeyIconName } from './OkeyIcon.tsx';
import { useOkeyTheme, useThemed } from './skin.ts';

/** One line of the talk at the table. */
export interface TalkLine { id: string; mine: boolean; name: string; userId: string | null; avatar: string | null; body: string }
export interface Talk {
  lines: readonly TalkLine[];
  /** Sends one line; answers with what went wrong, in words, or null. */
  say(body: string): Promise<string | null>;
  /** A name was tapped; a line was held. Null where there is nobody (practice). */
  onPerson: ((line: TalkLine) => void) | null;
  onReport: ((line: TalkLine) => void) | null;
  /** Who reads it, when that is not plain: against the computer nobody does. */
  note: string | null;
  /** Why the lines could not be read. */
  error: string | null;
  /** One-tap sentences. */
  phrases: readonly string[];
}

type Tab = 'stickers' | 'phrases' | 'lines';
const TABS: readonly { id: Tab; icon: OkeyIconName }[] = [{ id: 'stickers', icon: 'sticker' }, { id: 'phrases', icon: 'phrase' }, { id: 'lines', icon: 'lines' }];
const MOST = 300;

/** The talk beside the table: stickers, one-tap sentences and the written lines at the right edge, the table stays in view and can be played on. */
export function TalkPanel({ width, talk, onClose }: { width: number; talk: Talk; onClose: () => void }) {
  const t = useT();
  const td = useTDynamic();
  const a = useOkeyTheme();
  const styles = useThemed(createStyles);
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('stickers');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<ScrollViewInstance>(null);
  const right = Math.max(insets.right, 6);
  const railW = 74;
  const wide = Math.min(352, Math.round(width * 0.42));
  const column = (wide - railW - 20) / 4;

  const send = async (line: string, written: boolean) => {
    const body = line.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    const wrong = await talk.say(body);
    setBusy(false);
    if (wrong) { setError(wrong); return; }
    if (written) { setDraft(''); setTab('lines'); } else onClose();
  };
  const names: Record<Tab, string> = { stickers: t('okey.talk.stickers'), phrases: t('okey.talk.phrases'), lines: t('okey.talk.lines') };
  return (
    <Animated.View entering={SlideInRight.duration(200)} exiting={SlideOutRight.duration(160)} style={[styles.panel, { width: wide + right }]}>
      <LinearGradient colors={[...a.panel]} style={StyleSheet.absoluteFill} />
      <KeyboardScreen style={{ flex: 1, flexDirection: 'row', paddingRight: right }}>
        <View style={[styles.main, { paddingBottom: Math.max(insets.bottom, 8), paddingTop: Math.max(insets.top, 8) }]}>
          {tab === 'stickers' ? (
            <ScrollView style={styles.grow} contentContainerStyle={styles.stickers} keyboardShouldPersistTaps="handled">
              {STICKERS.map((s) => (
                <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={td(`messages.stickers.${s.id}`, s.emoji)} disabled={busy} onPress={() => void send(s.emoji, false)} style={({ pressed }) => [styles.sticker, { width: column, height: column }, pressed && styles.pressed]}>
                  <StickerView id={s.id} size={Math.round(Math.min(64, column - 4))} />
                </Pressable>
              ))}
            </ScrollView>
          ) : tab === 'phrases' ? (
            <ScrollView style={styles.grow} contentContainerStyle={styles.phrases} keyboardShouldPersistTaps="handled">
              {talk.phrases.map((x) => <Pressable key={x} accessibilityRole="button" disabled={busy} onPress={() => void send(x, false)} style={({ pressed }) => [styles.phrase, pressed && styles.pressed]}><Text variant="caption" numberOfLines={2} maxFontSizeMultiplier={1.15} style={styles.phraseText}>{x}</Text></Pressable>)}
            </ScrollView>
          ) : (
            <ScrollView ref={list} style={styles.grow} contentContainerStyle={styles.lines} keyboardShouldPersistTaps="handled" onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
              {talk.lines.length === 0 ? <Text variant="caption" style={{ color: a.dim }}>{t('games.chat.empty')}</Text> : null}
              {talk.lines.map((m) => {
                const sticker = stickerForEmoji(m.body);
                const open = m.mine ? null : talk.onPerson;
                return (
                  <View key={m.id} style={[styles.line, m.mine && styles.mine]}>
                    {m.mine ? null : <Pressable disabled={!open} onPress={() => open?.(m)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('games.talk.person', { name: m.name })}><Avatar name={m.name} size={26} uri={m.avatar} userId={m.userId ?? undefined} /></Pressable>}
                    <Pressable accessibilityLabel={m.mine ? m.body : `${m.name}: ${m.body}`} accessibilityHint={!m.mine && talk.onReport ? t('games.chat.reportHint') : undefined} onLongPress={!m.mine && talk.onReport ? () => talk.onReport?.(m) : undefined}
                      style={[styles.bubble, m.mine && styles.bubbleMine, sticker && styles.bare]}>
                      {m.mine ? null : <Text variant="caption" numberOfLines={1} style={[styles.who, { color: a.accent }]}>{m.name}</Text>}
                      {sticker ? <StickerView id={sticker} size={56} loops={1} label={td(`messages.stickers.${sticker}`, m.body)} /> : <Text variant="caption" style={{ color: m.mine ? a.goText : a.text, fontSize: 13, lineHeight: 18 }}>{m.body}</Text>}
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          )}
          {tab === 'lines' && talk.note ? <Text variant="caption" style={{ color: a.dim }}>{talk.note}</Text> : null}
          {error ?? talk.error ? <Text variant="caption" accessibilityLiveRegion="polite" style={{ color: a.danger }}>{error ?? talk.error}</Text> : null}
          <View style={styles.composer}>
            <TextInput value={draft} onChangeText={setDraft} maxLength={MOST} placeholder={t('games.chat.field')} placeholderTextColor={a.dim} accessibilityLabel={t('games.chat.field')} returnKeyType="send" submitBehavior="submit"
              onSubmitEditing={() => void send(draft, true)} selectionColor={a.accent} style={styles.input} />
            <Pressable accessibilityRole="button" accessibilityLabel={t('games.chat.send')} accessibilityState={{ disabled: !draft.trim() || busy, busy }} disabled={!draft.trim() || busy} onPress={() => void send(draft, true)} style={[styles.send, (!draft.trim() || busy) && { opacity: 0.55 }]}>
              <LinearGradient colors={[...a.go]} style={StyleSheet.absoluteFill} />
              <OkeyIcon name="send" size={21} on />
            </Pressable>
          </View>
        </View>
        <View style={[styles.rail, { width: railW, paddingTop: Math.max(insets.top, 8), paddingBottom: Math.max(insets.bottom, 8) }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('games.talk.close')} onPress={onClose} hitSlop={6} style={styles.close}><OkeyIcon name="close" size={18} /></Pressable>
          {TABS.map(({ id, icon }) => {
            const on = id === tab;
            return (
              <Pressable key={id} accessibilityRole="tab" accessibilityLabel={names[id]} accessibilityState={{ selected: on }} onPress={() => setTab(id)} style={[styles.tab, on && styles.tabOn]}>
                {on ? <LinearGradient colors={[...a.go]} style={StyleSheet.absoluteFill} /> : null}
                <OkeyIcon name={icon} size={27} on={on} />
                <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ color: on ? a.goText : a.text, fontSize: 10.5, lineHeight: 14, fontWeight: '700', textAlign: 'center' }}>{names[id]}</Text>
              </Pressable>
            );
          })}
        </View>
      </KeyboardScreen>
    </Animated.View>
  );
}

const createStyles = (a: OkeyTheme) => StyleSheet.create({
  panel: { position: 'absolute', right: 0, top: 0, bottom: 0, overflow: 'hidden', borderTopLeftRadius: 20, borderBottomLeftRadius: 20, borderLeftWidth: 1.5, borderLeftColor: a.plateEdge, shadowColor: SIGN.shade, shadowOpacity: 0.6, shadowRadius: 18, elevation: 16 },
  main: { flex: 1, minWidth: 0, paddingLeft: 10, gap: 6 },
  grow: { flex: 1 },
  stickers: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 6 },
  sticker: { alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  pressed: { backgroundColor: a.tab },
  phrases: { gap: 6, paddingBottom: 6 },
  phrase: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: a.tab, borderWidth: 1, borderColor: a.grid },
  phraseText: { color: a.text, fontSize: 13, lineHeight: 17, fontWeight: '700' },
  lines: { gap: 7, paddingBottom: 4 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  mine: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '82%', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 13, backgroundColor: a.tab },
  bubbleMine: { backgroundColor: a.go[1] },
  bare: { backgroundColor: 'transparent', padding: 0, paddingHorizontal: 0, paddingVertical: 0 },
  who: { fontSize: 10.5, lineHeight: 14, fontWeight: '700' },
  composer: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  input: { flex: 1, minWidth: 0, height: 42, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 0, backgroundColor: a.input, borderWidth: 1, borderColor: a.grid, color: a.text, fontFamily: FONT_SEMIBOLD, fontSize: 14 },
  send: { width: 42, height: 42, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rail: { alignItems: 'stretch', gap: 7, paddingHorizontal: 7 },
  close: { height: 40, alignItems: 'center', justifyContent: 'center' },
  tab: { flex: 1, maxHeight: 92, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 3, backgroundColor: a.tab },
  tabOn: { borderWidth: 1, borderColor: a.goEdge },
});
