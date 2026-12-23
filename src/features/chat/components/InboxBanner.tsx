import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { IconButton, Text } from '@/shared/components';

export interface BannerContent {
  /** Changes with every new message or notification: the banner slides in again and its time starts over. */
  key: string;
  leading: ReactNode;
  title: string;
  text?: string;
  route: string | null;
}

const VISIBLE_MS = 5000;

/** The card that slides in from the top when something arrives while the app is open. A tap opens it; it leaves by itself. */
export function InboxBanner({ content, onOpen, onClose }: { content: BannerContent; onOpen(route: string | null): void; onClose(): void }) {
  const t = useT();
  const { colors, radius, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const out = () => Animated.timing(slide, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => (finished ? close.current() : undefined));
    slide.setValue(0);
    Animated.timing(slide, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const timer = setTimeout(out, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [content.key, slide]);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 6, alignItems: 'center', opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }) }] }}
    >
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{ width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 6, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, ...shadow.floating }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[content.title, content.text].filter(Boolean).join(', ')}
          onPress={() => onOpen(content.route)}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}
        >
          {content.leading}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="bodyStrong" numberOfLines={content.text ? 1 : 2}>
              {content.title}
            </Text>
            {content.text ? (
              <Text variant="caption" tone="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
                {content.text}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <IconButton icon="close" variant="ghost" label={t('common.shared.close')} onPress={onClose} />
      </View>
    </Animated.View>
  );
}
