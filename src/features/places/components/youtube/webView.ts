import type { ComponentType, Ref } from 'react';
import type { WebView, WebViewProps } from 'react-native-webview';

/** react-native-webview, or null in a build made without its native part (it is in Expo Go). */
export function webView(): ComponentType<WebViewProps & { ref?: Ref<WebView> }> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('react-native-webview') as { WebView: ComponentType<WebViewProps & { ref?: Ref<WebView> }> }).WebView;
  } catch {
    return null;
  }
}
