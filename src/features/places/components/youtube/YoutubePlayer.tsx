import { memo, useEffect, useRef } from 'react';
import { Linking, StyleSheet } from 'react-native';
import type { WebView } from 'react-native-webview';

import { useTheme } from '@/core/theme';

import { readMessage, type PlayerProps } from './player';
import { webView } from './webView';

/** YouTube's own player on the phone. It is drawn once and only spoken to: the room around it is drawn thirty times a second. The web build has its own file. */
export const YoutubePlayer = memo(function YoutubePlayer({ address, handle, onMessage, onFailed }: PlayerProps) {
  const { colors } = useTheme();
  const ref = useRef<WebView>(null);
  const View = webView();
  const missing = View === null;
  useEffect(() => {
    if (missing) onFailed();
    handle.current = { send: (c) => ref.current?.injectJavaScript(`window.catpa&&window.catpa(${JSON.stringify(c)});true;`) };
    return () => {
      handle.current = null;
    };
  }, [missing, handle, onFailed]);
  if (!View) return null;
  return (
    <View
      ref={ref}
      source={{ uri: address }}
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.photoStage }]}
      originWhitelist={['*']}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      allowsFullscreenVideo
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      setSupportMultipleWindows={false}
      allowsLinkPreview={false}
      onError={onFailed}
      onHttpError={(e) => {
        if (e.nativeEvent.url.split('?')[0] === address.split('?')[0]) onFailed();
      }}
      onContentProcessDidTerminate={() => ref.current?.reload()}
      onRenderProcessGone={onFailed}
      onMessage={(e) => {
        const m = readMessage(e.nativeEvent.data);
        if (m) onMessage(m);
      }}
      onShouldStartLoadWithRequest={(r) => {
        if (r.url === 'about:blank' || r.url.split('?')[0] === address.split('?')[0]) return true;
        if (r.isTopFrame === false) return /^(?:https|about|blob|data):/.test(r.url);
        // "Watch on YouTube", an advertiser's page: outside the room
        if (/^https:/.test(r.url)) void Linking.openURL(r.url);
        return false;
      }}
    />
  );
});
