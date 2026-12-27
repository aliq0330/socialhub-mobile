import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { WebView } from 'react-native-webview';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, IconButton, Photo, ErrorState, Text } from '@/shared/components';

import { isSignIn, mayOpen, thumbOf, videoOfText, videoOfUrl, YOUTUBE_HOME, type VideoCard } from '../../engine/youtube';
import { lookUp } from '../../services/youtube';

import type { BrowserProps } from './browser';
import { webView } from './webView';

/** YouTube is there as a page (without the native part of the web view there is only the pasted link). */
export const canBrowse = webView() !== null;

/** Only says which address is open: YouTube changes it without loading a page. */
const TELL_ADDRESS = `(function(){var l='';setInterval(function(){if(location.href!==l){l=location.href;window.ReactNativeWebView.postMessage(l);}},400);})();true;`;

const createStyles = (t: Theme) => ({
  layer: { ...StyleSheet.absoluteFill, backgroundColor: t.colors.background },
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingVertical: 6 },
  grow: { flex: 1, minWidth: 0 },
  page: { flex: 1, backgroundColor: t.colors.surface },
  wait: { ...StyleSheet.absoluteFill, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.background },
  foot: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.background },
  cover: { width: 96, height: 54, borderRadius: 10, backgroundColor: t.colors.surface },
});

/** YouTube inside the room: one looks around as always, and what is open can be put on the list. Nothing but YouTube opens here, and nobody signs in here. */
export function YoutubeBrowser({ count, full, inList, onAdd, onClose }: BrowserProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const web = useRef<WebView>(null);
  const View_ = webView();
  const [address, setAddress] = useState(YOUTUBE_HOME);
  const [back, setBack] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [card, setCard] = useState<{ video: string; card: VideoCard | null; note: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const video = videoOfUrl(address);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (back) web.current?.goBack();
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [back, onClose]);
  useEffect(() => {
    if (!video) return undefined;
    let gone = false;
    setNote(null);
    void lookUp(video).then((r) => {
      if (!gone) setCard({ video, card: r.ok ? r.card : null, note: r.ok ? null : t(`places.youtube.errors.${r.why}`) });
    });
    return () => {
      gone = true;
    };
  }, [video, t]);
  const heard = useCallback((url: string) => setAddress((old) => (mayOpen(url) ? url : old)), []);
  const found = card?.video === video ? card : null;

  const paste = async () => {
    const id = videoOfText(await Clipboard.getStringAsync());
    if (!id) return setNote(t('places.youtube.errors.noLink'));
    setNote(null);
    web.current?.injectJavaScript(`location.href=${JSON.stringify(`${YOUTUBE_HOME}watch?v=${id}`)};true;`);
    return undefined;
  };
  const add = async () => {
    if (!found?.card) return;
    setBusy(true);
    const problem = await onAdd(found.card);
    setBusy(false);
    setNote(problem ?? t('places.youtube.added'));
  };
  const line = note ?? found?.note ?? (found?.card ? found.card.channel : video ? t('places.youtube.looking') : null);
  if (!View_) return null;
  return (
    <View style={[styles.layer, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]} accessibilityViewIsModal>
      <View style={[styles.bar, { paddingHorizontal: 12 }]}>
        <IconButton icon="chevron-left" label={t('common.shared.back')} disabled={!back} onPress={() => web.current?.goBack()} />
        <View style={styles.grow}>
          <Text variant="bodyStrong" numberOfLines={1}>{t('places.youtube.name')}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>{t('places.youtube.inList', { count })}</Text>
        </View>
        <Button label={t('places.youtube.paste')} variant="secondary" compact icon="copy" onPress={() => void paste()} />
        <IconButton icon="close" label={t('common.shared.close')} onPress={onClose} />
      </View>
      <View style={styles.page}>
        {failed ? (
          <ErrorState message={t('places.youtube.errors.network')} onRetry={() => { setFailed(false); setReady(false); }} />
        ) : (
          <View_
            ref={web}
            source={{ uri: YOUTUBE_HOME }}
            style={{ flex: 1, backgroundColor: colors.background }}
            originWhitelist={['*']}
            allowsInlineMediaPlayback
            allowsBackForwardNavigationGestures
            setSupportMultipleWindows={false}
            allowsLinkPreview={false}
            injectedJavaScript={TELL_ADDRESS}
            onMessage={(e) => heard(e.nativeEvent.data)}
            onNavigationStateChange={(s) => {
              setBack(s.canGoBack);
              heard(s.url);
            }}
            onLoadEnd={() => setReady(true)}
            onError={() => setFailed(true)}
            onContentProcessDidTerminate={() => web.current?.reload()}
            onRenderProcessGone={() => setFailed(true)}
            onShouldStartLoadWithRequest={(r) => {
              if (r.isTopFrame === false) return /^(?:https|about|blob|data):/.test(r.url);
              if (isSignIn(r.url)) setNote(t('places.youtube.noSignIn'));
              return mayOpen(r.url);
            }}
          />
        )}
        {!ready && !failed ? <View style={styles.wait} pointerEvents="none"><ActivityIndicator color={colors.text} /></View> : null}
      </View>
      {video || note ? (
        <View style={[styles.foot, { paddingHorizontal: 12, paddingBottom: Math.max(insets.bottom, 10) }]}>
          {video ? <Photo source={{ uri: thumbOf(video) }} style={styles.cover} /> : null}
          <View style={styles.grow}>
            {found?.card ? <Text variant="captionStrong" numberOfLines={2}>{found.card.title}</Text> : null}
            {line ? <Text variant="caption" tone="secondary" numberOfLines={2} accessibilityLiveRegion="polite">{line}</Text> : null}
          </View>
          {video ? <Button label={t(inList(video) ? 'places.youtube.isIn' : 'places.youtube.add')} compact icon={inList(video) ? 'check' : 'plus'} loading={busy} disabled={!found?.card || inList(video) || full} onPress={() => void add()} /> : null}
        </View>
      ) : null}
    </View>
  );
}
