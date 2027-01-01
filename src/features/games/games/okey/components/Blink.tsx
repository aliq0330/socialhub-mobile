import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

/** A green pulse over a place the player may take or put a tile; `strong` where a tile must be drawn now. Ignores touches. */
export function Blink({ radius = 6, strong = false }: { radius?: number; strong?: boolean }) {
  const [v] = useState(() => new Animated.Value(0.15));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: strong ? 1 : 0.75, duration: strong ? 520 : 850, useNativeDriver: true }),
      Animated.timing(v, { toValue: strong ? 0.35 : 0.15, duration: strong ? 520 : 850, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, strong]);
  return <Animated.View pointerEvents="none" style={[styles.blink, strong && styles.strong, { borderRadius: radius, opacity: v }]} />;
}

const styles = StyleSheet.create({
  blink: { position: 'absolute', left: -2, right: -2, top: -2, bottom: -2, borderWidth: 2, borderColor: '#46B364', backgroundColor: 'rgba(70,179,100,0.14)' },
  strong: { left: -6, right: -6, top: -6, bottom: -6, borderWidth: 4, borderColor: '#4DF08A', backgroundColor: 'rgba(77,240,138,0.34)', boxShadow: '0px 0px 14px 5px rgba(77,240,138,0.8)' },
});
