import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import type { Lecture } from '@/data/types';
import { useLibrary } from '@/lib/catalogue';
import { RATES, play, player, seek, setRate, setSleep, skip, togglePlay } from '@/lib/player';
import { useStore } from '@/lib/store';
import { GUTTER, color } from '@/lib/theme';
import { progress, resumeAt, settings } from '@/lib/user';

import { Arch } from './Arch';
import { Scrubber } from './Scrubber';
import { Txt } from './Txt';
import { Chip, ChipRow, Icon, IconButton, Tap } from './ui';

const SLEEP = [15, 30, 45, 60];

export function AudioPanel({ lecture, index }: { lecture: Lecture; index: number }) {
  const lib = useLibrary();
  const state = useStore(player);
  const { rate } = useStore(settings);
  const saved = useStore(progress)[lecture.talks[index].id];
  const [menu, setMenu] = useState<'speed' | 'sleep' | null>(null);
  const loaded = state.now?.talk === lecture.talks[index].id;
  const playing = loaded && state.playing;
  const position = loaded ? state.position : resumeAt(saved);
  const duration = loaded ? state.duration : (saved?.duration ?? 0);
  const press = () => (loaded ? togglePlay() : play(lecture, index));
  const sleeping = loaded && state.sleep !== null;

  return (
    <LinearGradient colors={[color.green, color.greenDeep, color.bg]} locations={[0, 0.5, 1]} style={{ paddingTop: 18, paddingBottom: 6 }}>
      <View style={{ alignItems: 'center' }}>
        <Arch speaker={lib.speakerOf(lecture)} width={168} active={playing} />
      </View>
      <View style={{ paddingHorizontal: GUTTER + 4, marginTop: 12 }}>
        <Scrubber position={position} duration={duration} onSeek={(s) => loaded && seek(s)} />
        {loaded && state.failed ? (
          <Txt kind="small" accessibilityLiveRegion="polite" style={{ color: color.danger, textAlign: 'center', marginTop: 6 }}>
            This audio could not be played. Check your connection and try again.
          </Txt>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
          <Tap
            onPress={() => setMenu(menu === 'speed' ? null : 'speed')}
            accessibilityLabel={`Speed, ${rate} times`}
            accessibilityState={{ expanded: menu === 'speed' }}
            style={{ width: 52, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Txt kind="item" style={{ color: rate === 1 ? color.text : color.gold }}>{rate}×</Txt>
          </Tap>
          <Skip by={-15} disabled={!loaded} />
          <Tap
            onPress={press}
            accessibilityLabel={playing ? 'Pause' : 'Play'}
            style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: color.gold, alignItems: 'center', justifyContent: 'center' }}
          >
            {loaded && state.loading ? (
              <ActivityIndicator color={color.bg} />
            ) : (
              <View style={{ marginLeft: playing ? 0 : 4 }}><Icon name={playing ? 'pause' : 'play'} size={32} tint={color.bg} /></View>
            )}
          </Tap>
          <Skip by={30} disabled={!loaded} />
          <View style={{ width: 52, alignItems: 'center' }}>
            <IconButton
              icon={sleeping ? 'moon' : 'moon-outline'}
              label="Sleep timer"
              selected={sleeping}
              disabled={!loaded}
              tint={sleeping ? color.gold : color.text}
              onPress={() => setMenu(menu === 'sleep' ? null : 'sleep')}
            />
          </View>
        </View>
      </View>
      {menu ? (
        <View style={{ marginTop: 10 }}>
          <ChipRow>
            {menu === 'speed'
              ? RATES.map((r) => <Chip key={r} label={`${r}×`} on={r === rate} onPress={() => { setRate(r); setMenu(null); }} />)
              : [
                  ...SLEEP.map((m) => <Chip key={m} label={`${m} min`} onPress={() => { setSleep(m); setMenu(null); }} />),
                  <Chip key="end" label="End of talk" on={state.sleep === 'end'} onPress={() => { setSleep('end'); setMenu(null); }} />,
                  sleeping ? <Chip key="off" label="Turn off" onPress={() => { setSleep(null); setMenu(null); }} /> : null,
                ]}
          </ChipRow>
        </View>
      ) : null}
    </LinearGradient>
  );
}

function Skip({ by, disabled }: { by: number; disabled: boolean }) {
  const back = by < 0;
  return (
    <Tap
      onPress={() => skip(by)}
      disabled={disabled}
      accessibilityLabel={`${back ? 'Back' : 'Forward'} ${Math.abs(by)} seconds`}
      style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      <Icon name={back ? 'play-back' : 'play-forward'} size={22} />
      <Txt kind="tiny" style={{ color: color.text, marginTop: 1 }}>{Math.abs(by)}s</Txt>
    </Tap>
  );
}
