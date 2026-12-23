import { StyleSheet } from 'react-native';

/** Distances every panel of the editor shares. */
export const panelStyles = StyleSheet.create({
  stack: { gap: 10, paddingBottom: 14 },
  chips: { gap: 6, paddingHorizontal: 14 },
  buttons: { flexDirection: 'row', gap: 8, paddingHorizontal: 14 },
  inset: { paddingHorizontal: 16 },
});
