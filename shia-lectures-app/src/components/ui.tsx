import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GUTTER, color, font } from '@/lib/theme';

import { Star } from './Star';
import { Txt } from './Txt';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, tint = color.text }: { name: IconName; size?: number; tint?: string }) {
  return <Ionicons name={name} size={size} color={tint} />;
}

export function Tap({ style, ...rest }: PressableProps & { style?: StyleProp<ViewStyle> }) {
  return <Pressable accessibilityRole="button" {...rest} style={({ pressed }) => [style, pressed && { opacity: 0.6 }]} />;
}

export function IconButton({
  icon, label, onPress, tint, size = 22, disabled, selected,
}: { icon: IconName; label: string; onPress: () => void; tint?: string; size?: number; disabled?: boolean; selected?: boolean }) {
  return (
    <Tap
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}
    >
      <Icon name={icon} tint={tint} size={size} />
    </Tap>
  );
}

export function Button({
  label, icon, onPress, quiet, style, disabled,
}: { label: string; icon?: IconName; onPress: () => void; quiet?: boolean; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const ink = quiet ? color.text : color.bg;
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      style={[
        {
          minHeight: 46, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, flexDirection: 'row', gap: 8,
          alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1,
          backgroundColor: quiet ? color.high : color.gold,
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} tint={ink} /> : null}
      <Txt kind="item" style={{ color: ink, flexShrink: 1 }}>{label}</Txt>
    </Tap>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Tap
      onPress={onPress}
      accessibilityState={{ selected: !!on }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={{
        minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center',
        backgroundColor: on ? color.gold : color.high,
      }}
    >
      <Txt kind="small" style={{ color: on ? color.bg : color.text, fontFamily: font.strong }}>{label}</Txt>
    </Tap>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: GUTTER, paddingVertical: 4 }}
    >
      {children}
    </ScrollView>
  );
}

export function SectionTitle({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: GUTTER, marginTop: 28, marginBottom: 10, minHeight: 32,
      }}
    >
      <Txt kind="heading" accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</Txt>
      {action && onPress ? (
        <Tap onPress={onPress} hitSlop={12} accessibilityLabel={`${action}: ${title}`}>
          <Txt kind="small" style={{ color: color.gold }}>{action}</Txt>
        </Tap>
      ) : null}
    </View>
  );
}

/** Top bar for pushed screens. */
export function TopBar({ title, right }: { title?: string; right?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View
      style={{
        paddingTop: top, paddingHorizontal: 8, minHeight: top + 52, flexDirection: 'row', alignItems: 'center',
        backgroundColor: color.bg,
      }}
    >
      <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Txt kind="item" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{title}</Txt>
      <View style={{ minWidth: 44, flexDirection: 'row', justifyContent: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function Bar({ value, tint = color.gold, height = 3 }: { value: number; tint?: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: color.line, overflow: 'hidden' }}>
      <View style={{ height, width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: tint }} />
    </View>
  );
}

export function Empty({ title, body, action, onPress }: { title: string; body: string; action?: string; onPress?: () => void }) {
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 36, paddingVertical: 48, gap: 10 }}>
      <Star size={54} tint={color.high} />
      <Txt kind="heading" style={{ textAlign: 'center', marginTop: 6 }}>{title}</Txt>
      <Txt kind="body" style={{ textAlign: 'center', color: color.muted }}>{body}</Txt>
      {action && onPress ? <Button label={action} onPress={onPress} quiet style={{ marginTop: 8 }} /> : null}
    </View>
  );
}
