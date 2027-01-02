import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { formatNumber, useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useTheme } from '@/core/theme';
import { Button, Card, Notice, Screen, Text } from '@/shared/components';
import { useScreenArea } from '@/shared/hooks';
import { PadButton } from '@/shared/venue/Pad';

import { AdminGate } from '../../components/AdminGate';
import { AppRun } from '../../engines/AppRun';
import { ENGINES_SITE } from '../../engines/files';
import { WAYS, rowsFrom, type Way } from '../../engines/meter';
import { keepResult, readResults, type Results } from '../../engines/results';
import { webView } from '../../engines/webView';

const pageOf = (way: Way): string => `${ENGINES_SITE}/${way}/index.html`;

function Engines() {
  const t = useT();
  const [results, setResults] = useState<Results>({});
  useFocusEffect(useCallback(() => { let on = true; void readResults().then((r) => { if (on) setResults(r); }); return () => { on = false; }; }, []));
  const one = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });
  const open = (way: Way) => { if (way !== 'app' && !webView()) void Linking.openURL(pageOf(way)); else router.push(ROUTES.adminEngine(way)); };
  return (
    <Screen gap={12}>
      <Text variant="body" tone="secondary">{t('moderation.admin.engines.intro')}</Text>
      <Notice message={t('moderation.admin.engines.same')} />
      {WAYS.map((way) => (
        <Card key={way}>
          <View style={{ gap: 10 }}>
            <Text variant="heading">{t(`moderation.admin.engines.${way}`)}</Text>
            {results[way]?.map((r) => <Text key={r.count} variant="caption">{t('moderation.admin.engines.row', { count: formatNumber(r.count), fps: one(r.fps), slow: one(r.slow), longest: one(r.longest), work: one(r.work) })}</Text>)
              ?? <Text variant="caption" tone="secondary">{t('moderation.admin.engines.none')}</Text>}
            <Button label={t('moderation.admin.engines.open')} compact onPress={() => open(way)} />
            {way === 'app' ? null : <Button label={t('moderation.admin.engines.safari')} variant="secondary" compact onPress={() => void Linking.openURL(pageOf(way))} />}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function One({ way }: { way: Way }) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height, onLayout } = useScreenArea();
  const [failed, setFailed] = useState(false);
  useNoSwipeBack();
  const Page = way === 'app' ? null : webView();
  const w = (k: 'measure' | 'jump' | 'people' | 'fps' | 'slow' | 'longest' | 'work' | 'loading' | 'failed') => t(`moderation.admin.engines.${k}`);
  // The page speaks the app's language.
  const [address] = useState(() => `${pageOf(way)}#${new URLSearchParams({ top: '52', w: JSON.stringify({ measure: w('measure'), jump: w('jump'), people: w('people'), fps: w('fps'), slow: w('slow'), longest: w('longest'), work: w('work'), loading: w('loading'), failed: w('failed'), again: t('common.shared.close') }) }).toString()}`);
  return (
    <View style={{ flex: 1, backgroundColor: colors.photoStage }} onLayout={onLayout}>
      {way === 'app' ? <AppRun size={{ width, height }} onRows={(rows) => { void keepResult('app', rows).then(() => router.back()); }} /> : null}
      {Page && !failed ? (
        <Page
          source={{ uri: address }}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.photoStage }]}
          originWhitelist={['https://*', 'http://127.0.0.1*']}
          scrollEnabled={false}
          bounces={false}
          contentInsetAdjustmentBehavior="never"
          setSupportMultipleWindows={false}
          onMessage={(e) => { const m = rowsFrom(e.nativeEvent.data); if (m && m.way === way) void keepResult(way, m.rows); }}
          onError={() => setFailed(true)}
          onHttpError={() => setFailed(true)}
          onContentProcessDidTerminate={() => setFailed(true)}
        />
      ) : null}
      {failed ? <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ color: colors.onPhoto }}>{w('failed')}</Text></View> : null}
      <View style={{ position: 'absolute', left: insets.left + 12, top: insets.top + 8 }}><PadButton icon="close" label={t('common.shared.close')} onPress={() => router.back()} /></View>
    </View>
  );
}

/** The engine trial (docs/ENGINE-TRIAL.md): one scene drawn three ways, and what was measured on this phone. Admins only. */
export function AdminEnginesScreen() {
  return <AdminGate min="admin">{() => <Engines />}</AdminGate>;
}
export function AdminEngineScreen() {
  const { way } = useLocalSearchParams<{ way: string }>();
  const known = WAYS.find((x) => x === way);
  return <AdminGate min="admin">{() => (known ? <One way={known} /> : null)}</AdminGate>;
}
