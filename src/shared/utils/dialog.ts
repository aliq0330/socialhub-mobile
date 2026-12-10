import { Alert, Platform } from 'react-native';

import { planWebAlert } from './alertPlan';

/**
 * Alert / confirm that also works in the web build. React Native Web's `Alert.alert` does nothing, so on the web these use the
 * browser's own dialogs. Texts are already translated by the caller.
 */
export function showMessage(title: string, message: string): void {
  if (Platform.OS === 'web') {
    (globalThis as { alert?: (m: string) => void }).alert?.(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

export function confirmAction(opts: { title: string; message: string; confirmLabel: string; cancelLabel: string; destructive?: boolean; onConfirm: () => void }): void {
  if (Platform.OS === 'web') {
    const ask = (globalThis as { confirm?: (m: string) => boolean }).confirm;
    if (ask?.(`${opts.title}\n\n${opts.message}`)) opts.onConfirm();
    return;
  }
  Alert.alert(opts.title, opts.message, [
    { text: opts.cancelLabel, style: 'cancel' },
    { text: opts.confirmLabel, style: opts.destructive ? 'destructive' : 'default', onPress: opts.onConfirm },
  ]);
}

let webAlertInstalled = false;

/**
 * Makes every existing `Alert.alert(...)` call work in the web build by showing it with the browser's `alert` / `confirm`.
 * Does nothing on iOS and Android. Called once at start-up (`app/_layout.tsx`).
 */
export function installWebAlert(): void {
  if (Platform.OS !== 'web' || webAlertInstalled) return;
  const g = globalThis as { alert?: (m: string) => void; confirm?: (m: string) => boolean };
  if (!g.alert || !g.confirm) return;
  webAlertInstalled = true;
  Alert.alert = (title, message, buttons) => {
    const plan = planWebAlert(title, message, buttons);
    if (plan.kind === 'message') {
      g.alert?.(plan.text);
      plan.after?.();
      return;
    }
    if (g.confirm?.(plan.text)) plan.onConfirm?.();
    else plan.onCancel?.();
  };
}
