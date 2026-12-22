import { View } from 'react-native';

import { Text } from './Text';

interface LetteringProps {
  children: string;
  size: number;
  /** The letters and the thick line round them. */
  color: string;
  edge: string;
  /** Typeface of the letters; the app's own without it. */
  font?: string;
  /** Width of the line round the letters. */
  line?: number;
}

/** Poster letters: a word with a thick line round it that is deeper at the foot. For one big word on a coloured ground (a game's name, "You won!"). */
export function Lettering({ children, size: wanted, color, edge, font, line: thick }: LetteringProps) {
  // Long words (a winner's full name) start smaller; the system's own fitting does the rest where it exists.
  const size = Math.round(wanted * Math.max(0.5, Math.min(1, 13 / children.length)));
  const line = thick ?? Math.max(2, size * 0.07);
  const base = { fontSize: size, lineHeight: Math.round(size * 1.32), textAlign: 'center' as const, letterSpacing: 0, ...(font ? { fontFamily: font, fontWeight: '400' as const } : { fontWeight: '800' as const }) };
  // React Native has no text outline: the word is drawn round itself first. The copies are silent, a screen reader meets the word once.
  const round = Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * Math.PI * 2) * line, Math.sin((i / 10) * Math.PI * 2) * line + line * 0.7] as const);
  return (
    <View style={{ alignSelf: 'stretch', paddingHorizontal: line, paddingBottom: line * 1.7 }}>
      <View>
        {round.map(([x, y], i) => (
          <View key={i} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={{ position: 'absolute', left: x, right: -x, top: y }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[base, { color: edge }]}>{children}</Text>
          </View>
        ))}
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[base, { color }]}>{children}</Text>
      </View>
    </View>
  );
}
