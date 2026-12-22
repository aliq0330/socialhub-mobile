import { useEffect, type ComponentType } from 'react';
import { Linking } from 'react-native';
import type { WebViewProps } from 'react-native-webview';

import { ENKAZ_LEAVE, isEnkazPage } from './address';

export interface EnkazFrameProps {
  address: string;
  color: string;
  onReady: () => void;
  onLeave: () => void;
  onFailed: () => void;
}

/** react-native-webview, or null in a build made without its native part (it is in Expo Go). */
function webView(): ComponentType<WebViewProps> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('react-native-webview') as { WebView: ComponentType<WebViewProps> }).WebView;
  } catch {
    return null;
  }
}

/** The page of ENKAZ on the phone (it stops its own clock and sound when the app goes to the background). The web build has its own file (EnkazFrame.web.tsx). */
export function EnkazFrame({ address, color, onReady, onLeave, onFailed }: EnkazFrameProps) {
  const View = webView();
  const missing = View === null;
  useEffect(() => {
    if (missing) onFailed();
  }, [missing, onFailed]);
  if (!View) return null;
  return (
    <View
      source={{ uri: address }}
      style={{ flex: 1, backgroundColor: color }}
      originWhitelist={['https://*', 'about:*']}
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      setSupportMultipleWindows={false}
      allowsLinkPreview={false}
      allowsBackForwardNavigationGestures={false}
      onLoadEnd={onReady}
      onError={onFailed}
      onHttpError={onFailed}
      onContentProcessDidTerminate={onFailed}
      onRenderProcessGone={onFailed}
      onMessage={(e) => { if (e.nativeEvent.data === ENKAZ_LEAVE) onLeave(); }}
      onShouldStartLoadWithRequest={(r) => {
        if (isEnkazPage(r.url)) return true;
        void Linking.openURL(r.url);
        return false;
      }}
    />
  );
}
