import { Text } from 'react-native';
import type { TextProps, TextStyle } from 'react-native';

import { color, font } from '@/lib/theme';

const styles = {
  hero: { fontFamily: font.display, fontSize: 40, lineHeight: 48, color: color.cream },
  title: { fontFamily: font.display, fontSize: 28, lineHeight: 35, color: color.cream },
  heading: { fontFamily: font.display, fontSize: 20, lineHeight: 26, color: color.cream },
  item: { fontFamily: font.strong, fontSize: 15, lineHeight: 20, color: color.text },
  body: { fontFamily: font.body, fontSize: 15, lineHeight: 22, color: color.text },
  small: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: color.muted },
  tiny: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: color.muted },
} satisfies Record<string, TextStyle>;

export type TxtKind = keyof typeof styles;

export function Txt({ kind = 'body', style, ...rest }: TextProps & { kind?: TxtKind }) {
  return <Text {...rest} maxFontSizeMultiplier={1.6} style={[styles[kind], style]} />;
}
