import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

/** A soft green pulse over a place the player may take or put a tile (not too bright). Ignores touches. */
export function Blink({ radius = 6 }: { radius?: number }) {
  const [v] = useState(() => new Animated.Value(0.15));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 0.75, duration: 850, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.15, duration: 850, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View pointerEvents="none" style={[styles.blink, { borderRadius: radius, opacity: v }]} />;
}

const styles = StyleSheet.create({
  blink: { position: 'absolute', left: -2, right: -2, top: -2, bottom: -2, borderWidth: 2, borderColor: '#46B364', backgroundColor: 'rgba(70,179,100,0.14)' },
});
