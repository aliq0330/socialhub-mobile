import { useState, type ComponentType } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, View } from 'react-native';
import type { WebViewProps } from 'react-native-webview';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';

import type { Attachment } from '../../types';
import { FileFace } from './FileFace';

/** react-native-webview, or null in a build made without its native part (it is in Expo Go). */
function webView(): ComponentType<WebViewProps> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('react-native-webview') as { WebView: ComponentType<WebViewProps> }).WebView;
  } catch {
    return null;
  }
}

/** A PDF or an office document. The iPhone draws these itself inside a web view; Android cannot, so there the file is opened outside. */
export function FilePage({ url, file, onShare }: { url: string; file: Attachment; onShare(): void }) {
  const t = useT();
  const { colors } = useTheme();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  // The first address stays: a renewed one must not load the document again.
  const [address] = useState(url);
  const Page = Platform.OS === 'ios' ? webView() : null;
  if (!Page) return <FileFace file={file} onShare={onShare} />;
  if (state === 'failed') return <FileFace file={file} onShare={onShare} note={t('messages.files.failed')} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.photoStage }}>
      <Page
        source={{ uri: address }}
        style={{ flex: 1, backgroundColor: colors.photoStage }}
        originWhitelist={['https://*', 'about:*']}
        javaScriptEnabled={false}
        setSupportMultipleWindows={false}
        allowsLinkPreview={false}
        onLoadEnd={() => setState((s) => (s === 'loading' ? 'ready' : s))}
        onError={() => setState('failed')}
        onHttpError={() => setState('failed')}
        onContentProcessDidTerminate={() => setState('failed')}
        onShouldStartLoadWithRequest={(r) => {
          if (r.navigationType !== 'click') return true;
          // A link inside the document leaves to the browser; it never replaces the document.
          if (/^https?:/i.test(r.url)) void Linking.openURL(r.url);
          return false;
        }}
      />
      {state === 'loading' ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={colors.onPhoto} /></View> : null}
    </View>
  );
}
