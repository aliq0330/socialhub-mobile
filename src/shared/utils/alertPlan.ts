/** One button of React Native's `Alert.alert`. */
export type AlertButtonLike = { text?: string; style?: string; onPress?: unknown };

function handler(button: AlertButtonLike | undefined): (() => void) | undefined {
  const fn = button?.onPress;
  return typeof fn === 'function' ? () => void (fn as () => unknown)() : undefined;
}

/**
 * How an `Alert.alert` call is shown with the browser's own dialogs (React Native Web's `Alert.alert` does nothing):
 * zero or one button is a plain message; otherwise the last non-cancel button is "OK" of a confirm dialog and the
 * cancel button (or the first one) is "Cancel". Every call in this app has at most one action and one cancel button.
 */
export type AlertPlan =
  | { kind: 'message'; text: string; after?: () => void }
  | { kind: 'confirm'; text: string; onConfirm?: () => void; onCancel?: () => void };

export function planWebAlert(rawTitle: string | null | undefined, message: string | null | undefined, buttons: readonly AlertButtonLike[] | undefined): AlertPlan {
  const title = rawTitle ?? '';
  const text = message ? `${title}\n\n${message}` : title;
  const list = buttons ?? [];
  if (list.length <= 1) {
    const only = list[0];
    return { kind: 'message', text, after: handler(only) };
  }
  const actions = list.filter((b) => b.style !== 'cancel');
  const action = (actions.length > 0 ? actions[actions.length - 1] : list[list.length - 1]) as AlertButtonLike;
  const cancel = list.find((b) => b.style === 'cancel') ?? (list[0] === action ? undefined : list[0]);
  return {
    kind: 'confirm',
    text,
    onConfirm: handler(action),
    onCancel: handler(cancel),
  };
}
