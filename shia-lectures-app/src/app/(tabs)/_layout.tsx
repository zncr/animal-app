import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniPlayer } from '@/components/MiniPlayer';
import { Txt } from '@/components/Txt';
import { Icon, Tap } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { color } from '@/lib/theme';

const TABS: Record<string, { label: string; icon: IconName; on: IconName }> = {
  index: { label: 'Home', icon: 'home-outline', on: 'home' },
  browse: { label: 'Browse', icon: 'grid-outline', on: 'grid' },
  find: { label: 'Find', icon: 'search-outline', on: 'search' },
  library: { label: 'My library', icon: 'bookmark-outline', on: 'bookmark' },
};

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.bg } }}
      tabBar={({ state, emitter, navigateToTab }) => (
        <View>
          <MiniPlayer />
          <View
            accessibilityRole="tablist"
            style={{ flexDirection: 'row', backgroundColor: color.raised, paddingBottom: bottom, borderTopWidth: 1, borderTopColor: color.line }}
          >
            {state.routes.map((route, i) => {
              const tab = TABS[route.name];
              const on = state.index === i;
              if (!tab) return null;
              return (
                <Tap
                  key={route.key}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!on && !e.defaultPrevented) navigateToTab(route.key);
                  }}
                  style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 56, gap: 3 }}
                >
                  <Icon name={on ? tab.on : tab.icon} size={22} tint={on ? color.gold : color.muted} />
                  <Txt kind="tiny" maxFontSizeMultiplier={1.2} style={{ color: on ? color.gold : color.muted }}>{tab.label}</Txt>
                </Tap>
              );
            })}
          </View>
        </View>
      )}
    >
      {Object.keys(TABS).map((name) => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  );
}
