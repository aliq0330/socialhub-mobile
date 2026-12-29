import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { useAppLinkWords } from '@/shared/hooks';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Avatar, Icon, Text, withFont, type IconName } from '@/shared/components';
import { KeyboardScreen, useKeyboardOpen } from '@/shared/components/KeyboardScreen';

import type { EmoteWheelState } from './EmoteWheel';
import { BAR, BIG_TALL, EDGE, PAD_STEP, PAD_TALL, type HudLayout } from './hudLayout';
import { BigButton, PadBar, PadButton, PadIcon, PadPanel, type HudStep } from './Pad';

/** The parts of the screen of a room one walks in; both kinds of room are put together from them (RULES.md C.9, `hudLayout.ts` says where they stand). */

const createStyles = (t: Theme) => {
  const p = t.colors.pad;
  const onPicture = { color: p.ink, textShadowColor: p.shade, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 };
  return {
    row: { position: 'absolute' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7 },
    column: { position: 'absolute' as const, width: 240, gap: 5, alignItems: 'flex-end' as const },
    seats: { position: 'absolute' as const, alignItems: 'center' as const },
    grow: { flex: 1, minWidth: 0 },
    title: { flex: 1, minWidth: 0, height: PAD_TALL - 6, paddingHorizontal: 5, justifyContent: 'center' as const },
    name: { ...onPicture, fontSize: 19, lineHeight: 24 },
    under: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5 },
    info: { ...onPicture, fontSize: 12, lineHeight: 16, flexShrink: 1 },
    count: { ...onPicture, fontSize: 12, lineHeight: 16, marginLeft: 4 },
    feed: { position: 'absolute' as const, gap: 6, alignItems: 'flex-start' as const, overflow: 'hidden' as const },
    notes: { gap: 6, alignItems: 'flex-start' as const, maxWidth: '100%' as const },
    lines: { gap: 3 },
    line: { ...onPicture, fontSize: 14, lineHeight: 19 },
    bars: { position: 'absolute' as const, alignItems: 'flex-end' as const, justifyContent: 'flex-end' as const, gap: 8, overflow: 'hidden' as const },
    spot: { position: 'absolute' as const },
    bar: { height: BAR, borderRadius: BAR / 2, flexDirection: 'row' as const, alignItems: 'center' as const, backgroundColor: p.body, borderWidth: 1.3, borderColor: p.hair, borderBottomWidth: 3, borderBottomColor: p.edge, overflow: 'hidden' as const },
    barOn: { borderWidth: 1.6, borderColor: p.lime, borderBottomWidth: 1.6, borderBottomColor: p.lime },
    barButton: { width: 46, height: BAR, alignItems: 'center' as const, justifyContent: 'center' as const },
    send: { width: 44, height: 40, borderRadius: 20, marginRight: 4, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: p.lime },
    problem: { position: 'absolute' as const, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: p.body, borderWidth: 1.3, borderColor: p.hair },
    panelTop: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'baseline' as const, gap: 8, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 5 },
    panelRow: { minHeight: 46, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, paddingHorizontal: 15 },
    pressed: { backgroundColor: p.well },
    away: { opacity: 0.5 },
    ink: { color: p.ink },
    dim: { color: p.dim },
    lime: { color: p.lime },
  };
};

/** Android's back button closes what is open before it leaves the room. */
export function useBackCloses(open: boolean, close: () => void): void {
  useEffect(() => {
    if (!open) return undefined;
    const s = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => s.remove();
  }, [open, close]);
}

/* ------------------------------------------------------------------ the row at the top */
interface TopProps {
  layout: HudLayout;
  /** The chat stands open at the left (landscape): the row moves beside it, without the room's name. */
  beside?: boolean;
  title: string;
  /** A small second line: how long the room is still open, or its code. */
  info?: string | null;
  /** The second line can be copied with a tap. */
  copy?: { label: string; onPress: () => void };
  /** How many are ready, after the second line. */
  count?: { text: string; spoken: string };
  spokenPeople: string;
  /** What is open under the row. */
  open: 'none' | 'people' | 'menu';
  onPeople: () => void;
  onMenu: () => void;
  onLeave: () => void;
  /** Null: who only watches makes no faces. */
  wheel: EmoteWheelState | null;
  /** `row`: expressions and moves stand in the row (one writes in landscape), `face`: only the expressions, `none`: neither (the whole chat is open). */
  emotes?: 'column' | 'row' | 'face' | 'none';
  /** Buttons of the place itself (a home). */
  tools?: ReactNode;
  /** The talking seats and my microphone (or the way to a seat). */
  seats?: ReactNode;
  mic?: ReactNode;
}

/** The picture is a little darker behind the words at the top. Under everything else of the room; a film goes without it. */
export function RoomShade({ layout }: { layout: HudLayout }) {
  const { pad } = useTheme().colors;
  return <LinearGradient colors={[pad.shade, pad.clear]} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: layout.shade }} pointerEvents="none" />;
}

/** Way out and the room's name at the left; people, menu, expressions and moves at the right. */
export function RoomTop({ layout, beside = false, title, info, copy, count, spokenPeople, open, onPeople, onMenu, onLeave, wheel, emotes = 'column', tools, seats, mic }: TopProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { pad } = useTheme().colors;
  const pads = (['emoji', 'moves'] as const).slice(0, emotes === 'face' || wheel?.onlyEmoji ? 1 : 2).map((page) => {
    if (!wheel || emotes === 'none') return null;
    const active = wheel.open && (page === 'emoji') === (wheel.tab === 'emoji');
    return (
      <GestureDetector key={page} gesture={wheel.drag[page]}>
        <View collapsable={false}><PadButton icon={page === 'emoji' ? 'face' : 'moves'} active={active} label={active ? t('multiplayer.emoteWheel.closeWheel') : page === 'emoji' ? t('multiplayer.worldScreen.emotes') : t('multiplayer.roomHud.moves')} onPress={() => wheel.toggle(page)} /></View>
      </GestureDetector>
    );
  });
  const words = (
    <>
      <Text variant="bodyStrong" numberOfLines={1} style={styles.name} accessibilityRole="header">{title}</Text>
      {info || count ? (
        <View style={styles.under}>
          {info ? <Text variant="captionStrong" numberOfLines={1} style={styles.info}>{info}</Text> : null}
          {copy ? <Icon name="copy" size={13} color={pad.ink} /> : null}
          {count ? <Text variant="captionStrong" numberOfLines={1} style={styles.count} accessibilityLabel={count.spoken}>{count.text}</Text> : null}
        </View>
      ) : null}
    </>
  );
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={[styles.row, { top: layout.top, left: beside && layout.chatWidth ? layout.chatWidth + EDGE : layout.left, width: layout.right - (beside && layout.chatWidth ? layout.chatWidth + EDGE : layout.left) }]} pointerEvents="box-none">
        <PadButton icon="door" label={t('common.shared.leaveRoom')} onPress={onLeave} />
        {beside ? <View style={styles.grow} pointerEvents="none" />
          : copy ? <Pressable style={styles.title} onPress={copy.onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${info ?? ''}. ${copy.label}`}>{words}</Pressable>
          : <View style={styles.title} pointerEvents="none">{words}</View>}
        {layout.wide && !beside && emotes !== 'row' && emotes !== 'face' ? seats : null}
        {layout.wide ? tools : null}
        {layout.wide || emotes === 'face' ? mic : null}
        {emotes === 'row' || emotes === 'face' ? pads : null}
        <PadButton icon="crowd" label={spokenPeople} active={open === 'people'} onPress={onPeople} />
        <PadButton icon="menu" label={t('multiplayer.roomHud.more')} active={open === 'menu'} onPress={onMenu} />
      </View>
      {!layout.wide && seats && emotes !== 'face' && open === 'none' ? <View style={[styles.seats, { top: layout.seats.top, left: layout.left, width: layout.seats.width }]} pointerEvents="box-none">{seats}</View> : null}
      {open === 'none' && (emotes === 'column' || (emotes === 'none' && !layout.wide)) ? (
        <View style={[styles.column, { top: layout.columnTop, left: layout.right - 240 }]} pointerEvents="box-none">
          {pads}
          {layout.wide || wheel?.open ? null : mic}
          {layout.wide || wheel?.open || emotes === 'none' ? null : tools}
        </View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ notices and the last lines of the chat */
export interface FlowLine { id: string; name: string; body: string; color?: string }

/** Everybody keeps one colour in the chat. */
export function nameColor(id: string, names: readonly string[]): string {
  let h = 7;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return names[h % names.length]!;
}

/** Under the room's name: what the room has to say, then the last lines of the chat without any box round them, then what passes. A tap on the lines opens the chat. */
export function RoomFeed({ layout, lines, typing, most, width, before, after, onPress, onNotes }: {
  layout: HudLayout; lines: readonly FlowLine[]; typing: boolean; before?: ReactNode; after?: ReactNode;
  /** Fewer lines and less width than usual, when something nothing may lie on is near (a film). */
  most?: number; width?: number;
  onPress: () => void;
  /** Height of the notices over the lines. */
  onNotes?: (height: number) => void;
}) {
  const { words } = useAppLinkWords();
  const t = useT();
  const styles = useStyles(createStyles);
  const { pad } = useTheme().colors;
  const count = most ?? (typing ? layout.feed.typing : layout.feed.lines);
  const wide = Math.min(layout.feed.width, width ?? layout.feed.width);
  const last = count > 0 && wide >= 90 ? lines.slice(-count) : [];
  return (
    <View style={[styles.feed, { left: layout.feed.left, top: layout.feed.top, width: layout.feed.width, maxHeight: layout.feed.maxHeight }]} pointerEvents="box-none">
      <View style={styles.notes} pointerEvents="box-none" onLayout={onNotes ? (e) => onNotes(Math.round(e.nativeEvent.layout.height)) : undefined}>{before}</View>
      {last.length > 0 ? (
        <Pressable style={[styles.lines, { maxWidth: wide }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={t('common.shared.roomChat')} accessibilityLiveRegion="polite">
          {last.map((l, i) => (
            <Text key={l.id} variant="caption" numberOfLines={i === last.length - 1 && most === undefined ? 2 : 1} style={styles.line}>
              <Text variant="captionStrong" style={[styles.line, { color: l.color ?? pad.lime }]}>{l.name}{'  '}</Text>
              {words(l.body)}
            </Text>
          ))}
        </Pressable>
      ) : null}
      {after}
    </View>
  );
}

/* ------------------------------------------------------------------ writing */
/** The line being written, one for the bar and for the open chat. `onSend` returns an error message, or null. */
export function useRoomWriter(onSend: (body: string) => Promise<string | null>, { max = 500, muted = false }: { max?: number; muted?: boolean } = {}) {
  const [text, setText] = useState('');
  const [writing, setWriting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  const send = async (body: string, typed = true) => {
    const line = body.trim();
    if (!line || sending || muted) return;
    setSending(true);
    const problem = await onSend(line);
    setSending(false);
    setError(problem);
    if (!problem && typed) setText('');
    // the next line can be written at once (on the web the tap on "send" took the focus)
    if (typed) input.current?.focus();
  };
  const start = useCallback(() => setWriting(true), []);
  const stop = useCallback(() => { input.current?.blur(); setWriting(false); setError(null); }, []);
  const onFocus = useCallback(() => { if (later.current) clearTimeout(later.current); setWriting(true); }, []);
  // a moment later: a tap on "send" takes the box's focus away before it arrives (web)
  const onBlur = useCallback(() => { if (later.current) clearTimeout(later.current); later.current = setTimeout(() => setWriting(false), 160); }, []);
  useEffect(() => {
    if (writing) input.current?.focus();
  }, [writing]);
  useEffect(() => {
    if (!error) return undefined;
    const id = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(id);
  }, [error]);
  useEffect(() => {
    // Android puts the keyboard away without taking the focus from the box
    const s = Platform.OS === 'web' ? null : Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => { s?.remove(); if (later.current) clearTimeout(later.current); };
  }, []);
  return { text, setText: (v: string) => setText(v.slice(0, max)), max, muted, writing, sending, error, input, send, start, stop, onFocus, onBlur };
}
export type RoomWriter = ReturnType<typeof useRoomWriter>;

function ChatBar({ writer, inside, onChat, dot }: { writer: RoomWriter; /** Landscape: the way to the whole chat is in the bar. */ inside: boolean; onChat: () => void; dot: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { pad } = useTheme().colors;
  const { writing, text } = writer;
  return (
    <View style={[styles.bar, writing && styles.barOn, !inside && { paddingLeft: 17 }]}>
      {inside ? (
        <Pressable style={styles.barButton} onPress={onChat} accessibilityRole="button" accessibilityLabel={t('common.shared.roomChat')}>
          <PadIcon name="speech" size={24} />
          {dot ? <View style={{ position: 'absolute', right: 6, top: 9, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: pad.body, backgroundColor: pad.lime }} /> : null}
        </Pressable>
      ) : null}
      <TextInput
        ref={writer.input}
        value={text}
        onChangeText={writer.setText}
        onFocus={writer.onFocus}
        onBlur={writer.onBlur}
        editable={!writer.muted}
        placeholder={writer.muted ? t('multiplayer.chatPanel.mutedRoom') : t('multiplayer.chatPanel.saySomething')}
        placeholderTextColor={pad.dim}
        selectionColor={pad.lime}
        accessibilityLabel={t('multiplayer.chatPanel.message')}
        returnKeyType="send"
        submitBehavior="submit"
        blurOnSubmit={false}
        disableFullscreenUI
        onSubmitEditing={() => void writer.send(text)}
        maxLength={writer.max}
        style={withFont({ flex: 1, minWidth: 0, height: BAR - 4, color: pad.ink, fontSize: 16, paddingVertical: 0, outlineWidth: 0, outlineStyle: 'solid' })}
      />
      {writing || text ? (
        <Pressable style={[styles.send, !text.trim() && { opacity: 0.5 }]} disabled={!text.trim() || writer.sending || writer.muted} onPress={() => void writer.send(text)} accessibilityRole="button" accessibilityLabel={t('multiplayer.chatPanel.send')}>
          <PadIcon name="plane" size={23} ink={pad.limeInk} />
        </Pressable>
      ) : (
        <Pressable style={styles.barButton} onPress={writer.start} importantForAccessibility="no" accessibilityElementsHidden><PadIcon name="plane" size={22} ink={pad.dim} /></Pressable>
      )}
    </View>
  );
}

interface BottomProps {
  layout: HudLayout;
  writer: RoomWriter;
  /** Lines nobody has read yet. */
  unread: number;
  onChat: () => void;
  /** What can be done here: the first `main` one is the big button, the others are small bars. */
  steps: readonly HudStep[];
  /** More of that, drawn by the place itself, over the bars. */
  children?: ReactNode;
  /** Upright: how many buttons more than expressions and moves stand at the right edge. */
  below?: number;
  /** A film or a ceremony has the picture: only the chat button is left. */
  quiet?: boolean;
  /** The wheel is open: nothing lies in its way. */
  covered?: boolean;
}

/** The chat bar and the steps for the right thumb. While one writes they stand on the keyboard, still side by side or one over the other. */
export function RoomBottom(props: BottomProps) {
  return <KeyboardScreen style={StyleSheet.absoluteFill} pointerEvents="box-none"><Bottom {...props} /></KeyboardScreen>;
}

function Bottom({ layout, writer, unread, onChat, steps, children, below = children ? 2 : 0, quiet = false, covered = false }: BottomProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const keyboard = useKeyboardOpen();
  const [full, setFull] = useState(0);
  const { wide, bar } = layout;
  const { writing } = writer;
  const bottom = keyboard ? 8 : bar.bottom;
  const big = steps.find((s) => s.main);
  const small = steps.filter((s) => s !== big);
  // who writes in landscape has the big button beside the bar, and no room for more
  const stepBottom = !writing ? layout.steps.bottom : wide ? bottom - 1 : bottom + BAR + 10;
  const barsBottom = !writing ? layout.steps.barsBottom : stepBottom + BIG_TALL + 8;
  const edge = full ? full - layout.right : EDGE;
  const place = !writing ? { left: bar.left, width: bar.width } : { left: layout.left, right: edge + (wide && big ? 94 : 0) };
  const barsRight = wide && big ? edge + 92 : edge;
  const showBar = (!quiet && !(covered && wide)) || writing;
  return (
    <View style={{ flex: 1 }} pointerEvents="box-none" onLayout={(e) => setFull(e.nativeEvent.layout.width)}>
      {quiet || covered || (writing && wide) ? null : (
        <View style={[styles.bars, { right: barsRight, top: layout.columnBottom + 8 + (wide ? 0 : below * PAD_STEP), bottom: big ? barsBottom : wide ? barsBottom : stepBottom, width: layout.steps.width }]} pointerEvents="box-none">
          {children}
          {small.map((s) => <PadBar key={s.key} step={s} />)}
        </View>
      )}
      {big && !quiet && !covered ? <View style={[styles.spot, { right: edge, bottom: stepBottom }]}><BigButton step={big} /></View> : null}
      {(!wide || quiet) && !writing ? (
        <View style={[styles.spot, { left: layout.left, bottom: bottom - 3 }]}><PadButton icon="speech" dot={unread > 0} label={unread > 0 ? `${t('common.shared.roomChat')}, ${t('multiplayer.roomHud.unread', { count: unread })}` : t('common.shared.roomChat')} onPress={onChat} /></View>
      ) : null}
      {showBar ? <View style={[styles.spot, place, { bottom }]}><ChatBar writer={writer} inside={wide} onChat={onChat} dot={unread > 0} /></View> : null}
      {writer.error ? <View style={[styles.problem, { left: place.left, bottom: bottom + BAR + 8 }]}><Text variant="caption" style={styles.ink} accessibilityRole="alert">{writer.error}</Text></View> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ what opens under the row at the top */
function Under({ open, layout, onClose, children }: { open: boolean; layout: HudLayout; onClose: () => void; children: ReactNode }) {
  const t = useT();
  useBackCloses(open, onClose);
  if (!open) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.shared.close')} />
      <View style={{ position: 'absolute', top: layout.panel.top, left: layout.right - layout.panel.width }}>
        <PadPanel width={layout.panel.width} maxHeight={layout.panel.maxHeight}>{children}</PadPanel>
      </View>
    </View>
  );
}

function PanelRow({ action, onClose }: { action: HudAction; onClose: () => void }) {
  const styles = useStyles(createStyles);
  return (
    <Pressable style={({ pressed }) => [styles.panelRow, pressed && styles.pressed]} onPress={() => { onClose(); action.onPress(); }} accessibilityRole="button" accessibilityLabel={action.label}>
      <PadIcon name={action.icon} size={24} />
      <Text variant="bodyStrong" style={[styles.grow, styles.ink]}>{action.label}</Text>
    </Pressable>
  );
}

export interface HudAction { key: string; icon: IconName; label: string; onPress: () => void }

/** What is needed rarely. Drawn in the room itself: no window of its own, so the phone does not turn and a sheet may open right after it. */
export function RoomMenu({ open, layout, items, onClose }: { open: boolean; layout: HudLayout; items: readonly HudAction[]; onClose: () => void }) {
  return (
    <Under open={open} layout={layout} onClose={onClose}>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingVertical: 7 }} bounces={false}>
        {items.map((a) => <PanelRow key={a.key} action={a} onClose={onClose} />)}
      </ScrollView>
    </Under>
  );
}

export interface HudPerson { id: string; name: string; uri?: string | null; /** What they do, or whether they are ready. */ state: string; away?: boolean; onPress?: () => void }

/** Who is in the room; `more` opens the full list (friends to call, the link, who watches). */
export function RoomPeople({ open, layout, title, count, people, more, onClose }: { open: boolean; layout: HudLayout; title: string; count: string; people: readonly HudPerson[]; more: readonly HudAction[]; onClose: () => void }) {
  const styles = useStyles(createStyles);
  return (
    <Under open={open} layout={layout} onClose={onClose}>
      <View style={styles.panelTop}>
        <Text variant="bodyStrong" style={styles.ink} accessibilityRole="header">{title}</Text>
        <Text variant="captionStrong" style={styles.lime}>{count}</Text>
      </View>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 6 }} bounces={false}>
        {people.map((p) => (
          <Pressable key={p.id} style={({ pressed }) => [styles.panelRow, pressed && styles.pressed]} disabled={!p.onPress} onPress={() => { onClose(); p.onPress?.(); }} accessibilityRole={p.onPress ? 'button' : undefined} accessibilityLabel={`${p.name}, ${p.state}`}>
            <View style={p.away && styles.away}><Avatar name={p.name} userId={p.id} uri={p.uri} size={32} /></View>
            <Text variant="bodyStrong" numberOfLines={1} style={[styles.grow, styles.ink]}>{p.name}</Text>
            <Text variant="caption" numberOfLines={1} style={styles.dim}>{p.state}</Text>
          </Pressable>
        ))}
        {more.map((a) => <PanelRow key={a.key} action={a} onClose={onClose} />)}
      </ScrollView>
    </Under>
  );
}
