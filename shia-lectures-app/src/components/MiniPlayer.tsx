import { useSegments } from 'expo-router';
import { View } from 'react-native';

import { useLibrary } from '@/lib/catalogue';
import { close, player, togglePlay } from '@/lib/player';
import { useStore } from '@/lib/store';
import { color } from '@/lib/theme';

import { Arch } from './Arch';
import { openLecture } from './LectureRow';
import { Txt } from './Txt';
import { Bar, IconButton, Tap } from './ui';

export function MiniPlayer() {
  const { now, playing, loading, failed, position, duration } = useStore(player);
  const lib = useLibrary();
  const lecture = now && lib.lecture(now.lecture);
  const segments = useSegments();
  if (!now || !lecture || segments[0] === 'lecture') return null;
  const title = lib.talkTitle(lecture, now.index);
  const speaker = lib.speakerOf(lecture);
  return (
    <View style={{ backgroundColor: color.high, borderTopWidth: 1, borderTopColor: color.line }}>
      <Bar value={duration ? position / duration : 0} height={2} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 4, paddingVertical: 6 }}>
        <Tap
          onPress={() => openLecture(lecture.id, now.index)}
          accessibilityLabel={`Open player: ${title}`}
          style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}
        >
          <Arch speaker={speaker} width={34} />
          <View style={{ flex: 1 }}>
            <Txt kind="item" numberOfLines={1}>{title}</Txt>
            <Txt kind="tiny" numberOfLines={1}>{failed ? 'Could not play this audio' : speaker?.name}</Txt>
          </View>
        </Tap>
        <IconButton
          icon={failed ? 'refresh' : playing ? 'pause' : loading ? 'ellipsis-horizontal' : 'play'}
          label={failed ? 'Try again' : playing ? 'Pause' : 'Play'}
          onPress={togglePlay}
        />
        <IconButton icon="close" label="Close player" onPress={close} tint={color.muted} />
      </View>
    </View>
  );
}
