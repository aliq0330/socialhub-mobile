import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { knownPhoneClass } from '@/core/gl';
import { useLanguage, useT } from '@/core/i18n';
import { useNoSwipeBack } from '@/core/navigation';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, ErrorState, Spinner } from '@/shared/components';

import { useTurned } from '../../kit/orientation';
import { ENKAZ_PAGE, enkazAddress } from './address';
import { EnkazFrame } from './EnkazFrame';

const createStyles = (t: Theme) => ({
  root: { flex: 1, backgroundColor: t.colors.gameCards.enkaz?.edge },
  cover: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 12, padding: t.layout.screenPadding },
  failed: { backgroundColor: t.colors.background },
  buttons: { flexDirection: 'row' as const, gap: 10 },
});

/**
 * ENKAZ inside the app: its page (docs/ENKAZ.md) over the whole screen, the phone on its side. The page has its own menus and its own
 * button back to the app; the way out drawn here is for a page that is still loading or did not open.
 */
export function EnkazScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const language = useLanguage();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [round, setRound] = useState(0);
  const failed = state === 'failed';
  useNoSwipeBack();
  useTurned(!failed);

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(ROUTES.gamesSolo);
  }, []);
  const ready = useCallback(() => setState((s) => (s === 'loading' ? 'ready' : s)), []);
  const fail = useCallback(() => setState('failed'), []);

  return (
    <View style={styles.root}>
      <StatusBar hidden={!failed} />
      {failed ? null : <EnkazFrame key={round} address={enkazAddress(language, knownPhoneClass())} color={colors.gameCards.enkaz?.edge ?? colors.background} onReady={ready} onLeave={leave} onFailed={fail} />}
      {state === 'loading' ? (
        <View style={styles.cover}>
          <Spinner />
          <Button label={t('games.enkaz.back')} variant="secondary" compact onPress={leave} />
        </View>
      ) : null}
      {failed ? (
        <View style={[styles.cover, styles.failed]}>
          <ErrorState title={t('games.enkaz.failedTitle')} message={t('games.enkaz.failedText')} onRetry={() => { setRound((n) => n + 1); setState('loading'); }} />
          <View style={styles.buttons}>
            <Button label={t('games.enkaz.browser')} variant="secondary" compact onPress={() => void Linking.openURL(ENKAZ_PAGE)} />
            <Button label={t('games.enkaz.back')} variant="secondary" compact onPress={leave} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
