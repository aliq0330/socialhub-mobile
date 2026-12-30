import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Button, Icon, IconButton, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { StageNotice } from '../../components/StageNotice';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import type { Round, View as Mail } from './engine/chat';
import { MAX_GUESS } from './engine/engine';
import { madeSoFar, openPost, roomLeft, toPost, type Post } from './engine/post';
import { sketchKit } from './kit';
import { EASELS } from './skins';
import { ERASER, SIDE, blank, shapeAt } from './view/ink';
import { Paper } from './view/Paper';
import { Tools, type Tool } from './view/Tools';
import { useDraft } from './view/useDraft';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  news: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, marginHorizontal: 12, marginBottom: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: t.colors.surfaceSecondary },
  word: { flexDirection: 'row' as const, justifyContent: 'center' as const, alignItems: 'flex-end' as const, minHeight: 40, paddingHorizontal: 12, paddingVertical: 4 },
  easel: { flex: 1, minHeight: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  frame: { borderRadius: 14, borderWidth: 5, overflow: 'hidden' as const },
  middle: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 20, gap: 14 },
  choice: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 58, paddingHorizontal: 16, borderRadius: t.radius.lg, backgroundColor: t.colors.primarySoft, borderWidth: 1.5, borderColor: t.colors.primary },
  tries: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, justifyContent: 'center' as const, gap: 6, paddingHorizontal: 12, paddingTop: 8, minHeight: 36 },
  tried: { paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  foot: { paddingHorizontal: 12, paddingTop: 8, gap: 8 },
  box: { height: 52, borderRadius: 26, borderWidth: 2, borderColor: t.colors.primary, backgroundColor: t.colors.surface, flexDirection: 'row' as const, alignItems: 'center' as const, paddingLeft: 18, paddingRight: 5 },
  input: { flex: 1, minWidth: 0, height: 48, color: t.colors.text, fontSize: 19, outlineWidth: 0 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  replay: { position: 'absolute' as const, right: 6, bottom: 6 },
});

/** The drawing as it was made: line by line, then it stays. */
function useFilm(art: Post | null, still: boolean) {
  const whole = useMemo(() => (art ? openPost(art, 1) : null), [art]);
  const [ink, setInk] = useState(() => whole ?? blank(1));
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!whole) return;
    if (still) { setInk(whole); return; }
    const points = whole.strokes.reduce((a, s) => a + s.p.length / 2, 0);
    const length = Math.min(12_000, Math.max(3000, points * 14 + whole.strokes.length * 60));
    const from = Date.now();
    const show = () => {
      const share = (Date.now() - from) / length;
      setInk(madeSoFar(whole, share));
      if (share >= 1) clearInterval(id);
    };
    const id = setInterval(show, 50);
    show();
    return () => clearInterval(id);
  }, [whole, still, run]);
  return { ink, again: () => setRun((x) => x + 1) };
}

/** Çiz ve Tahmin Et in a chat (docs/CHAT-GAMES.md): I draw whenever I like, my friend watches it being drawn and guesses, then we change places. */
export function SketchMail({ snapshot, session, me, playing, act, pending, onLeave, connection, keyboardTop }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(sketchKit);
  const { options, audio, feel, motion } = kit;
  const v = session.view as Mail;
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(1);
  const [tool, setTool] = useState<Tool>('pen');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const over = v.phase === 'done';
  const mine = playing && !over && me === v.turn;
  const draws = mine && v.phase === 'draw';
  const guesses = mine && v.phase === 'guess';
  const person = (id: string) => session.players.find((p) => p.id === id);
  const other = v.players.find((p) => p !== me) ?? v.drawer;
  const otherName = personName(person(other));
  const upper = (s: string) => s.toLocaleUpperCase(v.lang);

  const draft = useDraft(`${snapshot.room.id}|${v.round}`, options.steady === true);
  const film = useFilm(v.art, !motion || me === v.drawer);
  const ink = draws ? draft.ink : film.ink;
  const free = roomLeft(draft.ink);
  const size = Math.max(0, Math.floor(Math.min(area.w - 24, area.h - 4, 640)));
  const inner = Math.max(0, size - 10);
  const wood = EASELS[String(options.easel ?? 'oak')] ?? EASELS.oak!;

  const send = useCallback(async (action: { type: string; [key: string]: unknown }) => {
    const code = await act(action);
    if (code && code !== 'duplicate') { setError(code === 'word_used' ? t('arcade.sketch.chat.used') : gameErrorText(code)); audio.play('bad'); return false; }
    setError(null);
    return true;
  }, [act, audio, t]);

  /* What just came out, in sound. */
  const known = useRef(v.history.length);
  const missed = useRef(v.tries.length);
  useEffect(() => {
    if (v.history.length > known.current) { const found = v.history.at(-1)!.found; audio.play(found ? 'guessed' : 'reveal'); feel(found ? 'good' : 'pick'); field.current?.blur(); setText(''); }
    else if (v.tries.length > missed.current) { audio.play(v.tries.at(-1)!.close ? 'close' : 'bad'); feel('pick'); }
    known.current = v.history.length;
    missed.current = v.tries.length;
  }, [v.history, v.tries, audio, feel]);

  /* My pen. */
  const pos = (x: number, y: number): [number, number] => [(x / inner) * SIDE, (y / inner) * SIDE];
  const scratch = useRef(0);
  const pen = usePanGesture({
    runOnJS: true, enabled: draws && !pending, maxPointers: 1, minDistance: 0,
    onBegin: (e) => {
      const [x, y] = pos(e.x, e.y);
      if (tool === 'fill') { draft.change({ k: 'fill', id: shapeAt(draft.ink, x, y), c: color }); audio.play('like', { rate: 0.7 }); feel('pick'); return; }
      draft.down(x, y, tool === 'erase' ? ERASER : color, width);
    },
    onUpdate: (e) => {
      if (tool === 'fill') return;
      const [x, y] = pos(e.x, e.y);
      draft.move(x, y);
      const now = Date.now();
      if (options.scratch && now - scratch.current > 170 && Math.hypot(e.velocityX, e.velocityY) > 60) { scratch.current = now; audio.play('draw', { volume: 0.35, rate: 0.85 + Math.random() * 0.35 }); }
    },
    onFinalize: () => { if (tool !== 'fill') draft.up(); },
  });
  const post = () => { void send({ type: 'art', art: toPost(draft.ink) }).then((sent) => { if (sent) { draft.forget(); audio.play('swap'); feel('good'); } }); };
  const guess = () => {
    const word = text.trim();
    if (!word || pending) return;
    void send({ type: 'guess', text: word }).then((sent) => { if (sent) setText(''); });
  };
  const pass = () => confirmAction({ title: t('arcade.sketch.chat.passTitle'), message: t('arcade.sketch.chat.passText'), confirmLabel: t('arcade.sketch.chat.pass'), cancelLabel: t('common.shared.cancel'), destructive: true, onConfirm: () => void send({ type: 'pass' }) });

  const cameOut = (r: Round): string => {
    const guessedByMe = r.by !== me;
    if (!r.found) return guessedByMe ? t('arcade.sketch.chat.missedYou', { word: upper(r.word) }) : t('arcade.sketch.chat.missed', { name: otherName, word: upper(r.word) });
    return guessedByMe ? t('arcade.sketch.chat.foundYou', { word: upper(r.word), count: r.tries.length }) : t('arcade.sketch.chat.found', { name: otherName, word: upper(r.word), count: r.tries.length });
  };
  const line = over ? null : v.phase === 'pick' && mine ? t('arcade.sketch.pickYou') : draws ? t('arcade.sketch.chat.drawNow') : guesses ? t('arcade.sketch.chat.watch', { name: otherName })
    : v.phase === 'guess' ? t('arcade.sketch.chat.looks', { name: otherName }) : null;
  const shown = v.word ?? v.mask;
  const letters = [...shown];
  const cell = Math.min(26, Math.floor((Math.max(300, area.w) - 70) / Math.max(1, letters.length)));
  const last = v.history.at(-1);

  const sheet = (children: ReactNode, extra?: ReactNode) => (
    <View style={styles.easel} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setArea((a) => (a.w === w && a.h === h ? a : { w, h })); }}>
      {size > 60 ? <View style={[styles.frame, { width: size, height: size, borderColor: wood.wood, backgroundColor: wood.wood }]}>{children}{extra}</View> : null}
    </View>
  );

  let body: ReactNode;
  if (over) {
    const half = Math.max(80, Math.min(260, (area.w || 340) / 2 - 22));
    body = (
      <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 12, paddingTop: 8 }} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setArea((a) => (a.w === w && a.h === h ? a : { w, h })); }}>
        {v.history.map((r, i) => (
          <View key={i} style={{ width: half, gap: 6, alignItems: 'center' }}>
            <View style={[styles.frame, { borderColor: wood.wood, backgroundColor: wood.wood }]} accessible accessibilityLabel={t('arcade.sketch.canvas', { name: r.by === me ? t('games.results.you') : otherName })}>
              <Paper ink={openPost(r.art, i + 1)} kind={String(options.paper)} size={half - 10} />
            </View>
            <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ color: colors.primaryInk }}>{upper(r.word)}</Text>
            <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{cameOut(r)}</Text>
          </View>
        ))}
      </View>
    );
  } else if (v.phase === 'pick' && mine && v.options) {
    body = (
      <View style={styles.middle}>
        <Pop k={v.round} still={!motion} style={{ width: '100%', maxWidth: 360, gap: 10 }}>
          {v.options.map((o, i) => (
            <Pressable key={o.text} accessibilityRole="button" accessibilityLabel={`${o.text}, ${t('arcade.sketch.level', { n: o.level })}`} disabled={pending} onPress={() => { audio.play('swap'); feel('pick'); void send({ type: 'pick', index: i }); }} style={({ pressed }) => [styles.choice, { opacity: pending ? 0.6 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
              <Text variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ flex: 1 }}>{o.text}</Text>
              <View style={{ flexDirection: 'row' }}>{Array.from({ length: 3 }, (_, k) => <Icon key={k} name="star" size={15} filled={k < o.level} color={k < o.level ? colors.warning : colors.border} />)}</View>
            </Pressable>
          ))}
        </Pop>
      </View>
    );
  } else if (!mine && v.phase !== 'guess') {
    body = (
      <View style={styles.middle}>
        <Avatar name={otherName} uri={person(other)?.avatarUrl ?? null} userId={other} size={84} />
        <Text variant="heading" style={{ textAlign: 'center' }}>{t('arcade.sketch.chat.wait', { name: otherName })}</Text>
      </View>
    );
  } else {
    body = (
      <>
        <View style={styles.word} accessible accessibilityLabel={v.word ?? t('arcade.sketch.letters', { count: letters.filter((c) => c !== ' ').length })}>
          {letters.map((c, i) => (
            <View key={i} style={{ width: c === ' ' ? cell * 0.6 : cell, marginHorizontal: 1.5, alignItems: 'center', borderBottomWidth: c === ' ' ? 0 : 3, borderBottomColor: c === '_' ? colors.borderStrong : colors.primary }}>
              <Text style={{ fontFamily: typography.heading.fontFamily, fontSize: cell * 1.02, lineHeight: 34, color: colors.text }}>{c === '_' || c === ' ' ? ' ' : upper(c)}</Text>
            </View>
          ))}
        </View>
        {sheet(
          <GestureDetector gesture={pen}>
            <View style={{ width: inner, height: inner }} collapsable={false} accessible accessibilityLabel={draws ? t('arcade.sketch.canvasMine') : t('arcade.sketch.canvas', { name: personName(person(v.drawer)) })}>
              <Paper ink={ink} live={draws ? draft.live : null} kind={String(options.paper)} size={inner} />
            </View>
          </GestureDetector>,
          draws && ink.strokes.length === 0 && !draft.live ? (
            <View style={[styles.middle, { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }]} pointerEvents="none"><Text variant="heading" tone="secondary" style={{ textAlign: 'center', opacity: 0.7 }}>{t('arcade.sketch.startHint')}</Text></View>
          ) : guesses && motion ? <View style={styles.replay}><IconButton icon="refresh" label={t('arcade.sketch.chat.again')} onPress={film.again} /></View> : null,
        )}
        {v.phase === 'guess' ? (
          <View style={styles.tries} accessibilityLiveRegion="polite">
            {v.tries.map((x) => <View key={x.text} style={[styles.tried, x.close ? { borderColor: colors.warning } : null]}><Text variant="captionStrong" tone="secondary">{x.close ? t('arcade.sketch.closeYou', { word: x.text }) : x.text}</Text></View>)}
          </View>
        ) : null}
      </>
    );
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardAvoidingView keyboardVerticalOffset={keyboardTop ?? 0} style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <MatchTop title={over ? t('arcade.sketch.gallery') : t('arcade.sketch.chat.round', { round: v.round })} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} />
        <StageNotice error={error} connection={connection} watching={false} />
        {last && !over && !guesses ? (
          <View style={styles.news}>
            <Icon name={last.found ? 'check' : 'eye'} size={18} color={last.found ? colors.success : colors.textSecondary} />
            <Text variant="captionStrong" style={{ flex: 1 }}>{cameOut(last)}</Text>
            {last.points > 0 ? <Text variant="bodyStrong" tone="success">{`+${last.by === me ? last.points / 2 : last.points}`}</Text> : null}
          </View>
        ) : null}
        {body}
        <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
          {draws ? (
            <>
              {free ? null : <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.sketch.chat.full')}</Text>}
              <Tools
                color={color} width={width} tool={tool} left={options.hand === 'left'} canUndo={draft.ink.strokes.length > 0 || draft.ink.paper !== null}
                onColor={(i) => { setColor(i); if (tool === 'erase') setTool('pen'); audio.play('tap'); feel('tap'); }} onWidth={(i) => { setWidth(i); feel('tap'); }} onTool={(x) => { setTool(x); audio.play('tap'); feel('tap'); }}
                onUndo={() => { audio.play('swap'); draft.change({ k: 'undo' }); }} onClear={() => { audio.play('swap'); feel('heavy'); draft.change({ k: 'clear' }); }}
              />
              <Button label={t('arcade.sketch.chat.send')} icon="send" fullWidth disabled={draft.ink.strokes.length === 0} loading={pending} onPress={post} />
            </>
          ) : guesses ? (
            <>
              <View style={styles.box}>
                <TextInput
                  ref={field} accessibilityLabel={t('arcade.sketch.guess')} value={text} onChangeText={setText} maxLength={MAX_GUESS} autoCorrect={false} autoCapitalize="none" spellCheck={false}
                  placeholder={t('arcade.sketch.guess')} placeholderTextColor={colors.textMuted} selectionColor={colors.primary} returnKeyType="send" submitBehavior="submit" onSubmitEditing={guess} style={styles.input}
                />
                <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.sketch.sendGuess')} disabled={pending || !text.trim()} onPress={guess} style={[styles.round, { opacity: !pending && text.trim() ? 1 : 0.35 }]}><Icon name="arrow-up" size={22} color={colors.onPrimary} /></Pressable>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text variant="caption" tone="secondary" style={{ paddingLeft: 10 }}>{t('arcade.sketch.chat.tries', { count: v.left })}</Text>
                <Button compact variant="ghost" label={t('arcade.sketch.chat.pass')} disabled={pending} onPress={pass} />
              </View>
            </>
          ) : null}
        </View>
        {kit.sheet}
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  );
}
