import { useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { View } from 'react-native';
import type { GestureResponderEvent } from 'react-native';

import { clock } from '@/lib/format';
import { color } from '@/lib/theme';

import { Txt } from './Txt';

export function Scrubber({ position, duration, onSeek }: { position: number; duration: number; onSeek: (s: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const width = useRef(1);
  const left = useRef(0);
  const track = useRef<ComponentRef<typeof View>>(null);
  const at = (e: GestureResponderEvent) =>
    Math.min(1, Math.max(0, (e.nativeEvent.pageX - left.current) / width.current)) * duration;
  const shown = drag ?? position;
  const part = duration ? Math.min(1, shown / duration) : 0;
  return (
    <View>
      <View
        ref={track}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Position"
        accessibilityValue={{ text: `${clock(shown)} of ${clock(duration)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onSeek(position + (e.nativeEvent.actionName === 'increment' ? 30 : -30))}
        onLayout={() =>
          track.current?.measureInWindow((x: number, _y: number, w: number) => {
            left.current = x;
            width.current = w || 1;
          })
        }
        onStartShouldSetResponder={() => duration > 0}
        onMoveShouldSetResponder={() => duration > 0}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => setDrag(at(e))}
        onResponderMove={(e) => setDrag(at(e))}
        onResponderRelease={(e) => {
          onSeek(at(e));
          setDrag(null);
        }}
        onResponderTerminate={() => setDrag(null)}
        style={{ height: 36, justifyContent: 'center' }}
      >
        <View pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: color.line }}>
          <View style={{ height: 4, borderRadius: 2, width: `${part * 100}%`, backgroundColor: color.gold }} />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute', left: `${part * 100}%`, marginLeft: -8, width: 16, height: 16, borderRadius: 8,
            backgroundColor: color.gold, transform: [{ scale: drag === null ? 1 : 1.35 }],
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt kind="tiny" style={{ fontVariant: ['tabular-nums'] }}>{clock(shown)}</Txt>
        <Txt kind="tiny" style={{ fontVariant: ['tabular-nums'] }}>{duration ? `-${clock(duration - shown)}` : '--:--'}</Txt>
      </View>
    </View>
  );
}
