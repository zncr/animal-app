import { Image } from 'expo-image';
import { View } from 'react-native';

import type { Term } from '@/data/types';
import { color } from '@/lib/theme';

import { Star } from './Star';

/** Speaker portrait in the dome arch taken from the logo. */
export function Arch({ speaker, width, active }: { speaker?: Term; width: number; active?: boolean }) {
  const height = Math.round(width * 1.22);
  const shape = {
    borderTopLeftRadius: width / 2,
    borderTopRightRadius: width / 2,
    borderBottomLeftRadius: Math.max(4, width * 0.06),
    borderBottomRightRadius: Math.max(4, width * 0.06),
  };
  return (
    <View
      style={[
        shape,
        {
          width,
          height,
          overflow: 'hidden',
          backgroundColor: color.greenDeep,
          borderWidth: active ? 2 : 0,
          borderColor: color.gold,
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      <Star size={width * 0.46} tint={color.green} />
      {speaker?.photo ? (
        <Image
          source={speaker.photo}
          style={{ position: 'absolute', inset: 0 }}
          contentFit="cover"
          contentPosition="top"
          transition={150}
          accessible={false}
        />
      ) : null}
    </View>
  );
}
