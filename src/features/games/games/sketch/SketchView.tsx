import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Avatar, Icon, Text } from '@/shared/components';

import { StageNotice } from '../../components/StageNotice';
import { Burst } from '../../kit/Burst';
import { MatchTop } from '../../kit/MatchTop';
import { Pop } from '../../kit/Pop';
import { TimeRing } from '../../kit/TimeRing';
import { useMatchKit } from '../../kit/useMatchKit';
import { personName } from '../../labels';
import { gameErrorText } from '../../services/errors';
import type { GameViewProps } from '../types';

import { MAX_GUESS, PICK_MS, REVEAL_MS, type SketchEvent, type View as Match } from './engine/engine';
import { sketchKit } from './kit';
import { ERASER, SIDE, shapeAt } from './view/ink';
import { EASELS } from './skins';
import { Easel, Paper } from './view/Paper';
import { Tools, type Tool } from './view/Tools';
import { useInk } from './view/useInk';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.background },
  strip: { flexGrow: 0, flexShrink: 0 },
  stripIn: { gap: 8, paddingHorizontal: 12, paddingVertical: 4 },
  who: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, paddingRight: 12, paddingLeft: 4, height: 42, borderRadius: 21, backgroundColor: t.colors.surface, borderWidth: 2, borderColor: t.colors.border },
  word: { flexDirection: 'row' as const, justifyContent: 'center' as const, alignItems: 'flex-end' as const, minHeight: 40, paddingHorizontal: 12, paddingVertical: 4 },
  easel: { flex: 1, minHeight: 0, alignItems: 'center' as const, justifyContent: 'center' as const },
  frame: { borderRadius: 14, borderWidth: 5, borderColor: EASELS.oak!.wood, backgroundColor: EASELS.oak!.wood, overflow: 'hidden' as const, shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  cover: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 12 },
  card: { width: '100%' as const, maxWidth: 340, borderRadius: t.radius.xl, backgroundColor: withAlpha(t.colors.surface, 0.97), borderWidth: 2, borderColor: t.colors.primary, padding: 14, gap: 10 },
  choice: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 54, paddingHorizontal: 14, borderRadius: t.radius.lg, backgroundColor: t.colors.primarySoft, borderWidth: 1.5, borderColor: t.colors.primary },
  feed: { paddingHorizontal: 14, gap: 3, overflow: 'hidden' as const, justifyContent: 'flex-end' as const },
  foot: { paddingHorizontal: 12, paddingTop: 8, gap: 8 },
  row: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const },
  box: { flex: 1, minWidth: 0, height: 52, borderRadius: 26, borderWidth: 2, borderColor: t.colors.borderStrong, backgroundColor: t.colors.surface, flexDirection: 'row' as const, alignItems: 'center' as const, paddingLeft: 18, paddingRight: 5 },
  input: { flex: 1, minWidth: 0, height: 48, color: t.colors.text, fontSize: 19, outlineWidth: 0 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  like: { width: 52, height: 52, borderRadius: 26, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2, borderColor: t.colors.border, backgroundColor: t.colors.surface },
  grow: { flex: 1, minWidth: 0 },
});

export function SketchView({ snapshot, session, me, playing, offset, act, onLeave, connection }: GameViewProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const kit = useMatchKit(sketchKit);
  const { options, audio, feel, motion, ms } = kit;
  const v = session.view as Match;
  const over = v.phase === 'done';
  const drawing = playing && me === v.drawer;
  const draws = drawing && v.phase === 'draw';
  const guessing = playing && !drawing && v.phase === 'draw' && !v.solved.some((x) => x.by === me);
  const person = (id: string) => session.players.find((p) => p.id === id);
  const name = (id: string) => (id === me ? t('games.results.you') : personName(person(id)));
  const upper = (s: string) => s.toLocaleUpperCase(v.lang);

  const easel = EASELS[String(options.easel ?? 'oak')];
  const paper = useInk({ v, session: session.id, room: snapshot.room.id, me, offset, steady: options.steady === true });
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(1);
  const [tool, setTool] = useState<Tool>('pen');
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const size = Math.max(0, Math.floor(Math.min(area.w - 20, area.h - 4, 640)));
  const inner = Math.max(0, size - 10);

  const send = useCallback(async (action: { type: string; [key: string]: unknown }) => {
    const code = await act(action);
    // Too quick: the guess comes back, to be sent again a moment later.
    if (code === 'guess_slow') setText((now) => now || String(action.text ?? ''));
    // A guess that arrives just after the bell is nobody's mistake.
    if (code && code !== 'duplicate' && code !== 'wrong_phase') { setError(gameErrorText(code)); audio.play('bad'); return false; }
    setError(null);
    return code === null;
  }, [act, audio]);

  /* What just happened, in sound. */
  const heard = useRef(v.seq);
  useEffect(() => {
    const fresh = v.log.filter((e) => e.seq > heard.current);
    heard.current = v.seq;
    for (const e of fresh) {
      if (e.kind === 'turn') { audio.play('turn'); setText(''); setTool('pen'); if (e.by === me) feel('heavy'); }
      else if (e.kind === 'word') { audio.play('swap'); if (options.keyboard && playing && e.by !== me) setTimeout(() => field.current?.focus(), 350); }
      else if (e.kind === 'solved') { audio.play('guessed', { rate: 0.94 + 0.06 * (e.place ?? 1), volume: e.by === me || drawing ? 1 : 0.6 }); if (e.by === me || drawing) feel('good'); }
      else if (e.kind === 'close' && e.by === me) { audio.play('close'); feel('pick'); }
      else if (e.kind === 'like') { audio.play('like'); if (drawing) feel('tap'); }
      else if (e.kind === 'reveal') { audio.play('reveal'); field.current?.blur(); }
    }
  }, [v.log, v.seq, me, playing, drawing, options.keyboard, audio, feel]);
  const ended = useRef(over);
  useEffect(() => {
    if (!over || ended.current) return;
    ended.current = true;
    const best = Math.max(...Object.values(v.points));
    audio.play(me && v.points[me] === best ? 'win' : 'lose');
    feel('good');
  }, [over, v.points, me, audio, feel]);
  // The last ten seconds tick.
  useEffect(() => {
    if (v.phase !== 'draw' || !options.lastTen) return;
    const id = setInterval(() => { const left = Math.ceil((v.until + offset - Date.now()) / 1000); if (left > 0 && left <= 10) audio.play('tick', { rate: left <= 3 ? 1.4 : 1 }); }, 1000);
    return () => clearInterval(id);
  }, [v.phase, v.until, offset, options.lastTen, audio]);

  /* My pen. */
  const pos = (x: number, y: number): [number, number] => [(x / inner) * SIDE, (y / inner) * SIDE];
  const scratch = useRef(0);
  /** The clock chose my word: the server hears of my first line, or a word found from its letters earns me nothing. */
  const started = () => { if (v.phase === 'draw' && v.drew === false) void act({ type: 'drew' }); };
  const pen = usePanGesture({
    runOnJS: true, enabled: draws, maxPointers: 1, minDistance: 0,
    onBegin: (e) => {
      started();
      const [x, y] = pos(e.x, e.y);
      if (tool === 'fill') { paper.change({ k: 'fill', id: shapeAt(paper.ink, x, y), c: color }); audio.play('like', { rate: 0.7 }); feel('pick'); return; }
      paper.down(x, y, tool === 'erase' ? ERASER : color, width);
    },
    onUpdate: (e) => {
      if (tool === 'fill') return;
      const [x, y] = pos(e.x, e.y);
      paper.move(x, y);
      const now = Date.now();
      if (options.scratch && now - scratch.current > 170 && Math.hypot(e.velocityX, e.velocityY) > 60) { scratch.current = now; audio.play('draw', { volume: 0.35, rate: 0.85 + Math.random() * 0.35 }); }
    },
    onFinalize: () => { if (tool !== 'fill') paper.up(); },
  });

  const guess = () => {
    const word = text.trim();
    if (!word || !guessing) return;
    setText('');
    void send({ type: 'guess', text: word });
  };

  const feed = useMemo(() => {
    const from = v.log.findLastIndex((e) => e.kind === 'turn');
    return v.log.slice(from + 1).filter((e) => e.kind === 'guess' || e.kind === 'close' || e.kind === 'solved' || e.kind === 'like').filter((e) => options.feed || e.kind === 'solved' || e.by === me).slice(-24);
  }, [v.log, options.feed, me]);
  const say = (e: SketchEvent): { text: string; tone: string } =>
    e.kind === 'solved' ? { text: e.by === me ? t('arcade.sketch.youFound', { count: e.points ?? 0 }) : t('arcade.sketch.found', { name: name(e.by) }), tone: colors.success }
    : e.kind === 'like' ? { text: t('arcade.sketch.liked', { name: name(e.by) }), tone: colors.danger }
    : e.kind === 'close' ? { text: e.by === me ? t('arcade.sketch.closeYou', { word: e.text ?? '' }) : t('arcade.sketch.closeOther', { name: name(e.by) }), tone: colors.warning }
    : { text: `${name(e.by)}: ${e.text ?? ''}`, tone: colors.textSecondary };

  const line = over ? null : v.phase === 'pick' ? (drawing ? t('arcade.sketch.pickYou') : t('arcade.sketch.picking', { name: name(v.drawer) })) : drawing ? t('arcade.sketch.drawYou') : t('arcade.sketch.drawing', { name: name(v.drawer) });
  const clock = over ? null : v.phase === 'draw' ? <TimeRing deadline={new Date(v.until).toISOString()} offset={offset} total={v.seconds} /> : <TimeRing deadline={new Date(v.until).toISOString()} offset={offset} total={(v.phase === 'pick' ? PICK_MS : REVEAL_MS) / 1000} />;
  const shownWord = v.word ?? v.mask;
  const letters = [...shownWord];
  const cell = Math.min(26, Math.floor((Math.max(300, area.w) - 70) / Math.max(1, letters.length)));
  const liked = me !== null && v.likes.includes(me);
  const last = v.history.at(-1);
  const ranked = [...v.players].sort((a, b) => (v.points[b] ?? 0) - (v.points[a] ?? 0));
  const hearts = useMemo(() => Array.from({ length: 9 }, (_, i) => <Icon key={i} name="heart" size={20 + (i % 3) * 7} color={i % 2 ? colors.danger : colors.primary} filled />), [colors]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <MatchTop title={over ? t('arcade.sketch.over') : t('arcade.sketch.lap', { lap: v.lap, laps: v.laps })} line={line} big={options.bigText} onLeave={onLeave} onSettings={kit.openSettings} clock={clock} />
        {typing ? null : (
          <ScrollView horizontal style={styles.strip} contentContainerStyle={styles.stripIn} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always">
            {v.order.map((id) => {
              const found = v.solved.some((x) => x.by === id);
              return (
                <View key={id} style={[styles.who, { opacity: v.gone.includes(id) ? 0.45 : 1 }, id === v.drawer && !over ? { borderColor: colors.primary, backgroundColor: colors.primarySoft } : found ? { borderColor: colors.success } : null]} accessible accessibilityLabel={`${name(id)}, ${v.points[id] ?? 0}`}>
                  <Avatar name={personName(person(id))} uri={person(id)?.avatarUrl ?? null} userId={id} size={32} />
                  <View>
                    <Text variant="captionStrong" numberOfLines={1} style={{ maxWidth: 92, fontSize: 12, lineHeight: 15 }}>{name(id)}</Text>
                    <Text variant="captionStrong" tone="secondary" style={{ fontSize: 12, lineHeight: 15, fontVariant: ['tabular-nums'] }}>{v.points[id] ?? 0}</Text>
                  </View>
                  {over ? null : id === v.drawer ? <Icon name="brush" size={16} color={colors.primaryInk} /> : found ? <Icon name="check" size={16} color={colors.success} /> : null}
                </View>
              );
            })}
          </ScrollView>
        )}
        <StageNotice error={error} connection={connection} watching={!playing && !over} />

        <View style={styles.word} accessible accessibilityLabel={v.word ?? t('arcade.sketch.letters', { count: letters.filter((c) => c !== ' ').length })}>
          {v.phase === 'draw' || v.phase === 'reveal' ? (
            <>
              {letters.map((c, i) => (
                <View key={`${v.turn}-${i}`} style={{ width: c === ' ' ? cell * 0.6 : cell, marginHorizontal: 1.5, alignItems: 'center', borderBottomWidth: c === ' ' ? 0 : 3, borderBottomColor: c === '_' ? colors.borderStrong : colors.primary }}>
                  <Text style={{ fontFamily: typography.heading.fontFamily, fontSize: cell * 1.02, lineHeight: 34, color: v.word && !drawing ? colors.success : colors.text }}>{c === '_' || c === ' ' ? ' ' : upper(c)}</Text>
                </View>
              ))}
              {v.word ? null : <Text variant="captionStrong" tone="secondary" style={{ marginLeft: 8, marginBottom: 2 }}>{letters.filter((c) => c !== ' ').length}</Text>}
            </>
          ) : null}
        </View>

        <View style={styles.easel} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setArea((a) => (a.w === w && a.h === h ? a : { w, h })); }}>
          {size > 60 && area.h - size > 24 ? <Easel w={area.w} h={area.h} size={size} kind={String(options.easel ?? 'oak')} /> : null}
          {size > 60 ? (
            <View style={[styles.frame, { width: size, height: size }, easel ? { borderColor: easel.wood, backgroundColor: easel.wood } : null]}>
              <GestureDetector gesture={pen}>
                <View style={{ width: inner, height: inner }} collapsable={false} accessible accessibilityLabel={draws ? t('arcade.sketch.canvasMine') : t('arcade.sketch.canvas', { name: name(v.drawer) })}>
                  <Paper ink={paper.ink} live={paper.live} kind={String(options.paper)} size={inner} />
                </View>
              </GestureDetector>
              {draws && options.hints && paper.ink.strokes.length === 0 && !paper.live ? (
                <View style={styles.cover} pointerEvents="none"><Text variant="heading" tone="secondary" style={{ textAlign: 'center', opacity: 0.7 }}>{t('arcade.sketch.startHint')}</Text></View>
              ) : null}
              {v.phase === 'pick' ? (
                <View style={styles.cover}>
                  <Pop k={v.turn} still={!motion} style={{ width: '100%', alignItems: 'center' }}>
                    <View style={styles.card}>
                      {v.options ? (
                        <>
                          <Text variant="heading" style={{ textAlign: 'center' }}>{t('arcade.sketch.pickYou')}</Text>
                          {v.options.map((o, i) => (
                            <Pressable key={o.text} accessibilityRole="button" accessibilityLabel={`${o.text}, ${t('arcade.sketch.level', { n: o.level })}`} onPress={() => { audio.play('swap'); feel('pick'); void send({ type: 'pick', index: i }); }} style={({ pressed }) => [styles.choice, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
                              <Text variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.grow}>{o.text}</Text>
                              <View style={{ flexDirection: 'row' }}>{Array.from({ length: 3 }, (_, k) => <Icon key={k} name="star" size={15} filled={k < o.level} color={k < o.level ? colors.warning : colors.border} />)}</View>
                            </Pressable>
                          ))}
                        </>
                      ) : (
                        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
                          <Avatar name={personName(person(v.drawer))} uri={person(v.drawer)?.avatarUrl ?? null} userId={v.drawer} size={72} />
                          <Text variant="heading" style={{ textAlign: 'center' }}>{t('arcade.sketch.picking', { name: name(v.drawer) })}</Text>
                        </View>
                      )}
                    </View>
                  </Pop>
                </View>
              ) : null}
              {v.phase === 'reveal' && last ? (
                <View style={[styles.cover, { justifyContent: 'flex-end' }]} pointerEvents="none">
                  <Pop k={v.turn} delay={ms(250)} still={!motion} style={{ width: '100%', alignItems: 'center' }}>
                    <View style={[styles.card, { gap: 6, paddingVertical: 10 }]}>
                      <Text variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ textAlign: 'center', color: colors.primaryInk }}>{upper(last.word)}</Text>
                      {Object.keys(last.gains).length === 0 ? <Text variant="body" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.sketch.nobody')}</Text> : (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 2 }}>
                          {Object.entries(last.gains).sort((a, b) => b[1] - a[1]).map(([id, n]) => (
                            <View key={id} style={{ flexDirection: 'row', gap: 5, alignItems: 'center', maxWidth: 150 }}>
                              {id === v.drawer ? <Icon name="brush" size={14} color={colors.primaryInk} /> : null}
                              <Text variant="captionStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{name(id)}</Text>
                              <Text variant="captionStrong" tone="success" style={{ fontVariant: ['tabular-nums'] }}>{`+${n}`}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  </Pop>
                </View>
              ) : null}
              {over ? (
                <View style={[styles.cover, { backgroundColor: withAlpha(colors.background, 0.7) }]}>
                  <Pop still={!motion} style={{ width: '100%', alignItems: 'center' }}>
                    <View style={styles.card}>
                      <Text variant="heading" style={{ textAlign: 'center' }}>{t('arcade.sketch.over')}</Text>
                      {ranked.slice(0, 4).map((id, i) => (
                        <View key={id} style={styles.row}>
                          <Text variant="heading" style={{ width: 24, color: colors.primaryInk }}>{i + 1}</Text>
                          <Avatar name={personName(person(id))} uri={person(id)?.avatarUrl ?? null} userId={id} size={34} />
                          <Text variant="bodyStrong" numberOfLines={1} style={styles.grow}>{name(id)}</Text>
                          <Text variant="heading" style={{ fontVariant: ['tabular-nums'] }}>{v.points[id] ?? 0}</Text>
                        </View>
                      ))}
                    </View>
                  </Pop>
                </View>
              ) : null}
              {v.likes.length > 0 ? <Burst k={`${v.turn}-${v.likes.length}`} still={!motion} far={inner * 0.4} items={hearts} /> : null}
            </View>
          ) : null}
        </View>

        {over || draws && typing ? null : (
          <View style={[styles.feed, { height: draws ? 44 : typing ? 46 : 68 }]} accessibilityLiveRegion="polite">
            {feed.slice(draws || typing ? -2 : -3).map((e) => { const x = say(e); return <Text key={e.seq} variant={e.kind === 'guess' ? 'body' : 'bodyStrong'} numberOfLines={1} style={{ color: x.tone, fontSize: 15, lineHeight: 21, textAlign: 'center' }}>{x.text}</Text>; })}
          </View>
        )}

        <View style={[styles.foot, { paddingBottom: typing ? 8 : insets.bottom + 12 }]}>
          {draws ? (
            <Tools
              color={color} width={width} tool={tool} left={options.hand === 'left'} canUndo={paper.ink.strokes.length > 0 || paper.ink.paper !== null}
              onColor={(i) => { setColor(i); if (tool === 'erase') setTool('pen'); audio.play('tap'); feel('tap'); }} onWidth={(i) => { setWidth(i); feel('tap'); }} onTool={(x) => { setTool(x); audio.play('tap'); feel('tap'); }}
              onUndo={() => { audio.play('swap'); paper.change({ k: 'undo' }); }} onClear={() => { audio.play('swap'); feel('heavy'); paper.change({ k: 'clear' }); }}
            />
          ) : playing && !over && !drawing ? (
            <View style={[styles.row, options.hand === 'left' ? { flexDirection: 'row-reverse' } : null]}>
              <View style={[styles.box, guessing ? { borderColor: colors.primary } : { opacity: 0.6 }]}>
                <TextInput
                  ref={field} accessibilityLabel={t('arcade.sketch.guess')} value={text} onChangeText={setText} editable={guessing} maxLength={MAX_GUESS} autoCorrect={false} autoCapitalize="none" spellCheck={false}
                  placeholder={v.phase === 'draw' && !guessing ? t('arcade.sketch.waitOthers') : t('arcade.sketch.guess')} placeholderTextColor={colors.textMuted} selectionColor={colors.primary} returnKeyType="send" submitBehavior="submit" onSubmitEditing={guess}
                  onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} style={styles.input}
                />
                <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.sketch.sendGuess')} disabled={!guessing || !text.trim()} onPress={guess} style={[styles.round, { opacity: guessing && text.trim() ? 1 : 0.35 }]}><Icon name="arrow-up" size={22} color={colors.onPrimary} /></Pressable>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.sketch.like')} accessibilityState={{ selected: liked, disabled: v.phase === 'pick' || liked }} disabled={v.phase === 'pick' || liked} onPress={() => { feel('good'); void send({ type: 'like' }); }} style={[styles.like, { opacity: v.phase === 'pick' ? 0.4 : 1 }, liked ? { borderColor: colors.danger } : null]}>
                <Icon name="heart" size={25} color={colors.danger} filled={liked} />
              </Pressable>
            </View>
          ) : <View style={{ height: 52 }} />}
        </View>
        {kit.sheet}
      </KeyboardAvoidingView>
    </GestureHandlerRootView>
  );
}
