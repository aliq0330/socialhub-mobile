import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, usePreventRemove, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { cubicBezier, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { rememberFace } from '@/core/faces';
import { ROUTES } from '@/core/config/routes';
import { useLanguage, useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useCurrentUserId } from '@/features/account/public';
import { GlassBackdrop } from '@/shared/components';
import { showMessage } from '@/shared/utils';

import { BoutiqueSheet } from '../components/BoutiqueSheet';
import { CharacterPanel } from '../components/CharacterPanel';
import { ClothesPanel, type WardrobePart } from '../components/ClothesPanel';
import { CreatorStage, type CreatorStageHandle, type FetchState, type StageStatus } from '../components/CreatorStage';
import { CreatorText, HEAVY, ICONS, LineIcon, PillButton, RoundButton, useCreatorColors, useLetterFont } from '../components/creatorUi';
import { FacePanel } from '../components/FacePanel';
import { HairPanel } from '../components/HairPanel';
import { MovePanel } from '../components/MovePanel';
import { TurnDial } from '../components/TurnDial';
import { avatarClip } from '../engine/animations';
import { withoutTried } from '../engine/boutique';
import { putOn, withoutClothes, wornClothes } from '../engine/clothes';
import { normalizeCreatorConfig } from '../engine/config';
import { portraitOf } from '../engine/portrait';
import { wearCostume, withoutCostumeBeard, type CostumeDef } from '../engine/costumes';
import { POSING_CLIP, SAVED_CLIP, change, changeBody, outfitOf, startHistory, undo, type Look, type Wardrobe } from '../engine/creatorPanels';
import { DESIGN_HEIGHT, PART_TURN, layoutFor, lettering, mapY, upperCase, wrapDegrees, type StudioFrame } from '../engine/studioShot';
import { starterConfig, starterOutfit } from '../engine/starterLook';
import type { HairColorId } from '../engine/hairColor';
import type { SkinToneId } from '../engine/skin';
import type { AvatarClipId, AvatarCreatorConfig, ClothId, ClothSlot, Sex, WingId } from '../engine/types';
import { creatorKeys } from '../hooks/creatorQueries';
import { useWardrobe } from '../hooks/useWardrobe';
import { setStageSink } from '../runtime/stage';
import { creatorConfigService } from '../services';
import { clearCrumb, writeCrumb } from '../services/launchGuardStore';
import { GUEST, cleanName, lookFor } from '../store/creatorLocal';
import { useCreatorStore } from '../store/creatorStore';

type Part = 'body' | 'face' | 'hair' | 'clothes' | 'animation';
const PARTS: readonly Part[] = ['body', 'face', 'hair', 'clothes', 'animation'];
/** What the screen shows: the panels, the character alone, or the moment after saving. */
type Mode = 'edit' | 'preview' | 'saved';

const EASE = cubicBezier(0.2, 0.8, 0.2, 1);
/** Wider screens (web, tablet): the panels keep a phone's width in the middle. */
const MAX_WIDTH = 460;

/** The look somebody left off with on this device, or the one this account starts with. */
function firstLook(owner: string, fresh: boolean, seed: string): Look {
  return lookFor(useCreatorStore.getState(), owner, fresh) ?? { config: starterConfig(seed), name: '' };
}

/**
 * The avatar creator: the live 3D character on the whole screen with its name in big letters behind it, a dial that turns it, one
 * panel at a time (character, face, hair, clothes, animation) and a floating bar to go between them. Saving ends in a short celebration.
 * Built one to one from the design canvas of 2026-12-22 (docs/AVATAR-CREATOR.md); positions are pixels of that design (`mapY`).
 *
 * It closes only with its X button (no swipe back: sideways drags turn the character). Opened with `?required=1` (first sign-in
 * without a 3D avatar) it cannot be left until the avatar is saved to the account; only if the 3D view fails to load does a
 * "skip for now" appear, so a broken device never traps anyone.
 */
export function AvatarCreatorScreen() {
  const t = useT();
  const language = useLanguage();
  const c = useCreatorColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const calm = useReducedMotion();
  const letterFont = useLetterFont();
  const userId = useCurrentUserId();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ required?: string; part?: string }>();
  const required = params.required === '1';
  const open = params.part;
  useNoSwipeBack();

  // crash guard: leave a breadcrumb of the loading stage; it is removed when the creator is ready or closed normally, so one
  // that is still there at the next launch means the app was killed while loading (see engine/launchGuard.ts)
  useEffect(() => {
    setStageSink((stage) => writeCrumb(stage, required));
    writeCrumb('open', required);
    return () => {
      setStageSink(null);
      clearCrumb();
    };
  }, [required]);

  const owner = userId ?? GUEST;
  /** Draws the starting look: the account (guests do not reach this screen; without an id chance decides). */
  const [seed] = useState(() => userId ?? `${GUEST}:${Math.random()}`);
  const [history, setHistory] = useState(() => startHistory(firstLook(owner, required, seed)));
  const { config, name } = history.look;
  const [part, setPart] = useState<Part>(open === 'wedding' ? 'clothes' : 'body');
  const [wardrobePart, setWardrobePart] = useState<WardrobePart>(open === 'wedding' ? 'wedding' : 'top');
  const [mode, setMode] = useState<Mode>('edit');
  const [savedNote, setSavedNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [onAccount, setOnAccount] = useState(false);
  const [status, setStatus] = useState<StageStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState<FetchState>('none');
  const [stageKey, setStageKey] = useState(0);
  const stage = useRef<CreatorStageHandle>(null);
  const wardrobe = useRef<Wardrobe>({});
  const shop = useWardrobe();
  /** Clothes that are only tried on: buying (or taking them off) comes before saving. */
  const [toBuy, setToBuy] = useState<readonly ClothId[]>([]);

  const edit = useCallback((next: Partial<Look>, kind = '') => setHistory((h) => change(h, next, kind, Date.now())), []);

  // the required first-time creator cannot be left (Android back, any other route change) until saved, unless 3D failed
  const locked = required && !onAccount && status !== 'error';
  usePreventRemove(locked || mode === 'preview', () => setMode((m) => (m === 'preview' ? 'edit' : m)));
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // the account copy wins over an older device draft, once
  const loadedRemote = useRef(false);
  useEffect(() => {
    if (!userId || loadedRemote.current) return;
    loadedRemote.current = true;
    void creatorConfigService.load(userId).then((r) => {
      if (!r.ok || !r.value) return;
      const local = useCreatorStore.getState();
      if (local.owner === userId && local.savedAt && local.savedAt >= r.value.config.updatedAt) return;
      const { config: saved, name: savedName } = r.value;
      setHistory((h) => startHistory({ config: saved, name: savedName || h.look.name }));
      useCreatorStore.getState().markSaved(saved, savedName, saved.updatedAt, userId);
    });
  }, [userId]);

  // the device draft follows every change
  useEffect(() => {
    useCreatorStore.getState().setDraft(config, cleanName(name), owner);
  }, [config, name, owner]);

  const onStatus = useCallback((s: StageStatus, e: string | null) => {
    setStatus(s);
    setError(e);
    if (s === 'ready') clearCrumb(); // the creator got through loading: the launch is fine
  }, []);

  // the dial follows the character on every frame, without drawing the screen again
  const turn = useSharedValue<number>(PART_TURN.body);
  const [side, setSide] = useState<0 | 1 | 2 | 3>(0);
  const onTurn = useCallback(
    (degrees: number) => {
      turn.value = wrapDegrees(degrees);
      setSide((Math.round(wrapDegrees(degrees) / 90) % 4) as 0 | 1 | 2 | 3);
    },
    [turn],
  );
  const onTurnBy = useCallback((degrees: number) => stage.current?.turnBy(degrees), []);

  const goTo = (next: Part) => {
    Keyboard.dismiss();
    if (next !== part) stage.current?.turnTo(next === 'clothes' && wardrobePart === 'wings' ? PART_TURN.wings : PART_TURN[next]);
    setPart(next);
  };
  const goToWardrobe = (next: WardrobePart) => {
    stage.current?.turnTo(next === 'wings' ? PART_TURN.wings : PART_TURN.clothes);
    setWardrobePart(next);
  };

  const pickSex = (sex: Sex) => {
    if (sex === config.sex) return;
    wardrobe.current[config.sex] = outfitOf(config);
    edit({ config: changeBody(config, sex, wardrobe.current, seed) });
  };
  const pickCloth = (slot: ClothSlot, id: ClothId | null) => {
    edit({ config: putOn(config, slot, id) });
  };
  const pickCostume = (costume: CostumeDef | null) => edit({ config: costume ? wearCostume(config, costume) : withoutClothes(withoutCostumeBeard(config)) });
  const pickWings = (id: WingId | null) => {
    const { wings: _old, ...rest } = config;
    edit({ config: id ? { ...rest, wings: id } : rest });
  };
  const pickHairColor = (id: HairColorId | null) => {
    const { hairColor: _old, ...rest } = config;
    edit({ config: id ? { ...rest, hairColor: id } : rest });
  };
  const pickSkin = (id: SkinToneId | null) => {
    const { skinTone: _old, ...rest } = config;
    edit({ config: id ? { ...rest, skinTone: id } : rest });
  };
  const pickClip = (animation: AvatarClipId) => edit({ config: { ...config, animation } });
  const changeFace = (next: AvatarCreatorConfig, kind: string) => edit({ config: next }, kind);

  const celebrate = (note: string) => {
    setSavedNote(note);
    stage.current?.turnTo(PART_TURN.saved);
    setMode('saved');
  };
  const tried = wornClothes(config).filter((id) => shop.priceOf(id) !== null);
  const takeOff = () => {
    edit({ config: withoutTried(config, tried, starterOutfit(config.sex, seed)) });
    setToBuy([]);
  };
  const save = async (bought = false) => {
    if (saving) return;
    Keyboard.dismiss();
    if (userId && !bought && !shop.closed && tried.length) return setToBuy(tried);
    const at = new Date().toISOString();
    const saved = normalizeCreatorConfig({ ...config, updatedAt: at });
    const clean = cleanName(name);
    useCreatorStore.getState().markSaved(saved, clean, at, owner);
    if (!userId) {
      celebrate(t('avatarCreator.ui.savedLocalSignedOut'));
      return;
    }
    setSaving(true);
    const r = await creatorConfigService.save({ userId, config: saved, name: clean });
    setSaving(false);
    if (r.ok) {
      // profiles and rooms show the new avatar right away
      queryClient.setQueryData(creatorKeys.of(userId), { config: saved, name: clean });
      rememberFace(userId, portraitOf(saved));
      setOnAccount(true);
      celebrate(t('avatarCreator.ui.savedHint'));
    } else if (r.error.code === 'garment_not_owned') {
      void shop.refetch();
      setToBuy(tried);
    } else if (r.error.code === 'not_available') celebrate(t('avatarCreator.ui.savedLocal'));
    else showMessage(t('avatarCreator.ui.save'), t('avatarCreator.ui.saveFailed'));
  };

  // ---- layout
  const layout = layoutFor(height, insets);
  const bottomOf = (designBottom: number) => designBottom + layout.lift;
  const panelWidth = Math.min(width, MAX_WIDTH);
  const wide = mode !== 'edit';
  const wear = part === 'clothes' && (wardrobePart === 'bottom' || wardrobePart === 'shoes' || wardrobePart === 'costume' || wardrobePart === 'wedding');
  const frame: StudioFrame = wide ? 'saved' : part === 'face' || part === 'hair' ? part : part === 'animation' || wear ? 'full' : 'half';
  const clip = mode === 'saved' ? SAVED_CLIP : mode === 'preview' || part === 'animation' ? avatarClip(config) : POSING_CLIP;
  const word = upperCase(name.trim() || t('avatarCreator.ui.letters'), language);
  const letters = lettering(word, Math.min(width, 520), mode === 'saved', layout);
  const lettersOn = wide || (part !== 'face' && part !== 'hair');
  const slow = (ms: number) => (calm ? 0 : ms);

  // the keyboard lifts the panel so that the name stays in sight (the field ends 116 px above the bottom edge)
  const lift = useSharedValue(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      lift.value = withTiming(-Math.max(0, e.endCoordinates.height + 12 - bottomOf(116)), { duration: slow(250) });
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => {
      lift.value = withTiming(0, { duration: slow(250) });
    });
    return () => {
      show.remove();
      hide.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insets.bottom, calm]);
  const lifted = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));

  const labels: Record<Part, string> = {
    body: t('avatarCreator.ui.chooseBody'),
    face: t('avatarCreator.ui.chooseFace'),
    hair: t('avatarCreator.ui.chooseHair'),
    clothes: t('avatarCreator.ui.chooseClothes'),
    animation: t('avatarCreator.ui.chooseAnimation'),
  };

  return (
    <GestureHandlerRootView style={{ flex: 1, overflow: 'hidden', backgroundColor: c.bg }}>
      <GlassBackdrop />

      {letterFont ? (
        <Animated.Text
          aria-hidden
          allowFontScaling={false}
          numberOfLines={1}
          ellipsizeMode="clip"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: letters.top,
            textAlign: 'center',
            fontFamily: letterFont,
            fontSize: letters.size,
            lineHeight: letters.size * 1.25,
            color: c.letter,
            opacity: lettersOn ? 1 : 0,
            transform: [{ scale: lettersOn ? 1 : 1.25 }],
            transitionProperty: ['opacity', 'transform'],
            transitionDuration: [slow(450), slow(600)],
            transitionTimingFunction: ['ease', EASE],
          }}
        >
          {word}
        </Animated.Text>
      ) : null}

      <CreatorStage key={stageKey} ref={stage} config={config} clip={clip} frame={frame} layout={layout} width={width} touchHeight={mapY(wide ? 640 : 466, layout)} onStatus={onStatus} onFetch={setFetching} onTurn={onTurn} />

      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, lifted]}>
        {/* the character goes down into the page colour; below the screen the colour goes on, for when the keyboard lifts it all */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: -500, height: bottomOf(430) + 500, opacity: wide ? 0 : 1, transitionProperty: 'opacity', transitionDuration: slow(400) }}>
          <LinearGradient colors={[c.clear, c.bg]} style={{ height: 73 }} />
          <View style={{ flex: 1, backgroundColor: c.bg }} />
        </Animated.View>

        <Animated.View
          pointerEvents={wide ? 'none' : 'box-none'}
          aria-hidden={wide}
          style={[
            StyleSheet.absoluteFill,
            {
              left: (width - panelWidth) / 2,
              right: (width - panelWidth) / 2,
              opacity: wide ? 0 : 1,
              transform: [{ translateY: wide && !calm ? 60 : 0 }],
              transitionProperty: ['opacity', 'transform'],
              transitionDuration: [slow(300), slow(500)],
              transitionTimingFunction: ['ease', EASE],
            },
          ]}
        >
          <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: bottomOf(DESIGN_HEIGHT - 514), height: 48, flexDirection: 'row', alignItems: 'center', paddingLeft: 60, paddingRight: 16 }}>
            <TurnDial turn={turn} side={side} width={panelWidth - 60 - 44 - 16} onTurnBy={onTurnBy} />
            <RoundButton icon={ICONS.expand} size={19} label={t('avatarCreator.ui.showWhole')} onPress={() => setMode('preview')} />
          </View>

          <View style={{ position: 'absolute', left: 0, right: 0, bottom: bottomOf(104), height: 220 }}>
            {part === 'body' ? <CharacterPanel sex={config.sex} skinTone={config.skinTone} name={name} width={panelWidth} onSex={pickSex} onSkin={pickSkin} onName={(v) => edit({ name: v }, 'name')} /> : null}
            {part === 'face' ? <FacePanel config={config} width={panelWidth} onChange={changeFace} /> : null}
            {part === 'hair' ? <HairPanel config={config} width={panelWidth} onHair={(id) => pickCloth('hair', id)} onColor={pickHairColor} /> : null}
            {part === 'clothes' ? <ClothesPanel config={config} part={wardrobePart} width={panelWidth} onPart={goToWardrobe} onCloth={pickCloth} onWings={pickWings} onCostume={pickCostume} priceOf={shop.priceOf} closed={shop.closed} /> : null}
            {part === 'animation' ? <MovePanel sex={config.sex} clip={avatarClip(config)} width={panelWidth} onClip={pickClip} /> : null}
          </View>

          <View
            accessibilityRole="tablist"
            style={{ position: 'absolute', left: 16, right: 16, bottom: bottomOf(26), height: 66, padding: 5, borderRadius: 33, flexDirection: 'row', backgroundColor: c.dock, boxShadow: `inset 0 0 0 1px ${c.edge}, 0 14px 34px ${c.shadow}` }}
          >
            {PARTS.map((id) => {
              const on = id === part;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="tab"
                  accessibilityLabel={labels[id]}
                  accessibilityState={{ selected: on }}
                  onPress={() => goTo(id)}
                  style={{ flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: on ? c.dockOn : c.clear }}
                >
                  <LineIcon paths={ICONS[id]} size={23} width={1.7} color={on ? c.accentInk : c.text2} />
                  <CreatorText size={11.5} weight="600" color={on ? c.accentInk : c.text2} numberOfLines={1}>
                    {labels[id]}
                  </CreatorText>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>

      <Animated.View
        pointerEvents={mode === 'saved' ? 'none' : 'box-none'}
        style={{ position: 'absolute', left: 16, right: 16, top: layout.headerTop, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: mode === 'saved' ? 0 : 1, transitionProperty: 'opacity', transitionDuration: slow(300) }}
      >
        {locked || (required && !onAccount) ? null : <RoundButton icon={ICONS.close} size={20} label={t('avatarCreator.ui.close')} onPress={close} />}
        <View pointerEvents="none" style={{ flex: 1 }}>
          {required && !onAccount ? (
            <>
              <CreatorText weight={HEAVY} numberOfLines={1}>
                {t('avatarCreator.ui.requiredTitle')}
              </CreatorText>
              <CreatorText size={12} color={c.text2} numberOfLines={2} style={{ lineHeight: 15 }}>
                {t('avatarCreator.ui.requiredHint')}
              </CreatorText>
            </>
          ) : null}
        </View>
        <RoundButton icon={ICONS.undo} size={20} label={t('avatarCreator.ui.undo')} color={history.past.length ? c.text : c.tick} disabled={!history.past.length} onPress={() => setHistory(undo)} />
        <PillButton label={t('avatarCreator.ui.save')} height={44} accent busy={saving} onPress={() => void save()} />
      </Animated.View>

      {status !== 'ready' ? (
        <View pointerEvents={status === 'error' ? 'box-none' : 'none'} style={{ position: 'absolute', left: 32, right: 32, top: mapY(110, layout), height: mapY(440, layout) - mapY(110, layout), alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          {status === 'loading' ? <ActivityIndicator color={c.accentInk} /> : null}
          <CreatorText weight={HEAVY} style={{ textAlign: 'center' }}>
            {status === 'error' ? t('avatarCreator.ui.loadFailed') : t('avatarCreator.ui.loading')}
          </CreatorText>
          {status === 'error' && error ? (
            <CreatorText size={13} color={c.text2} style={{ textAlign: 'center' }}>
              {error}
            </CreatorText>
          ) : null}
          {status === 'error' ? (
            <PillButton
              label={t('avatarCreator.ui.retry')}
              height={44}
              accent
              onPress={() => {
                setStatus('loading');
                setStageKey((k) => k + 1);
              }}
            />
          ) : null}
          {status === 'error' && required ? <PillButton label={t('avatarCreator.ui.skipForNow')} height={44} onPress={() => router.replace('/')} /> : null}
        </View>
      ) : null}

      {status === 'ready' && fetching !== 'none' ? (
        <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 32, right: 32, top: layout.headerTop + 56, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: c.dock, boxShadow: `inset 0 0 0 1px ${c.edge}, 0 6px 18px ${c.shadow}` }}>
            {fetching === 'busy' ? <ActivityIndicator size="small" color={c.accentInk} /> : null}
            <CreatorText size={13} weight="600" color={c.text2} style={{ flexShrink: 1, lineHeight: 17, textAlign: 'center' }}>
              {t(fetching === 'busy' ? 'avatarCreator.ui.fetching' : 'avatarCreator.ui.fetchFailed')}
            </CreatorText>
          </View>
        </View>
      ) : null}

      {mode === 'preview' ? <PillButton label={t('avatarCreator.ui.backToEditing')} height={50} padding={12} onPress={() => setMode('edit')} style={{ position: 'absolute', left: width / 2 - 100, width: 200, bottom: bottomOf(40) }} /> : null}

      {mode === 'saved' ? (
        <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: (width - panelWidth) / 2 + 20, right: (width - panelWidth) / 2 + 20, bottom: bottomOf(32), gap: 10 }}>
          <CreatorText accessibilityRole="header" size={28} weight="700" numberOfLines={2} style={{ lineHeight: 32, letterSpacing: -0.28, textAlign: 'center' }}>
            {name.trim() ? t('avatarCreator.ui.savedTitle', { name: name.trim() }) : t('avatarCreator.ui.savedTitleNoName')}
          </CreatorText>
          <CreatorText color={c.text2} style={{ marginBottom: 8, textAlign: 'center' }}>
            {savedNote}
          </CreatorText>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PillButton label={t('avatarCreator.ui.backToEditing')} height={52} padding={12} onPress={() => setMode('edit')} style={{ flex: 1 }} />
            <PillButton label={t('avatarCreator.ui.seeOnProfile')} height={52} padding={12} accent onPress={() => router.dismissTo(ROUTES.profile)} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}

      <BoutiqueSheet
        items={toBuy}
        visible={toBuy.length > 0}
        onClose={() => setToBuy([])}
        onBought={() => {
          setToBuy([]);
          void save(true);
        }}
        onTakeOff={takeOff}
      />
    </GestureHandlerRootView>
  );
}
