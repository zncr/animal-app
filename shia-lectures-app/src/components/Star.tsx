import { useId } from 'react';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { color } from '@/lib/theme';

const D =
  'M270.496 179.243L240.458 210.875L239.289 255.082H200.292V213.878C200.292 203.875 196.224 194.8 189.666 188.232C184.213 182.787 177.028 179.071 168.999 177.969V159.949H166.078V150.68C166.965 150.615 167.852 150.42 168.718 150.075C171.228 149.081 173.068 147.072 173.933 144.716C173.262 145.386 172.462 145.926 171.531 146.294C168.025 147.698 164.065 146.056 162.68 142.642C161.317 139.207 163.048 135.296 166.575 133.892C167.506 133.524 168.458 133.351 169.389 133.395C167.138 132.271 164.455 132.077 161.923 133.092C157.226 134.972 154.932 140.287 156.815 144.976C157.789 147.374 159.65 149.146 161.901 150.053V159.949H158.979V177.969C141.299 180.41 127.686 195.556 127.686 213.878V255.082H88.6893L87.5207 210.875L57.5046 179.243L87.5207 147.612L88.6893 104.053L132.318 102.908L164 72.9185L195.661 102.908L239.289 104.053L240.458 147.612L270.496 179.243Z';

/** The Shia Lectures star with the dome cut out of it. */
export function Star({ size, tint }: { size: number; tint?: string }) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return (
    <Svg width={size} height={(size * 182.163) / 212.991} viewBox="57.5046 72.9185 212.991 182.163" aria-hidden>
      <Defs>
        <LinearGradient id={id} x1="88.97" y1="45.74" x2="239.03" y2="255.08" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={color.goldLight} />
          <Stop offset="1" stopColor={color.gold} />
        </LinearGradient>
      </Defs>
      <Path d={D} fill={tint ?? `url(#${id})`} />
    </Svg>
  );
}
