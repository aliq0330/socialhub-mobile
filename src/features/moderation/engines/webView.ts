import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import type { WebViewProps } from 'react-native-webview';

/** react-native-webview, or null where it is not (a browser, a build made without its native part; it is in Expo Go). */
export function webView(): ComponentType<WebViewProps> | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('react-native-webview') as { WebView: ComponentType<WebViewProps> }).WebView;
  } catch {
    return null;
  }
}
