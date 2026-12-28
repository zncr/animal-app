import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Arch } from '@/components/Arch';
import { Txt } from '@/components/Txt';
import { Chip, ChipRow, Empty, Icon, Tap } from '@/components/ui';
import { searchKey, words } from '@/data/text';
import type { Term, TermKind } from '@/data/types';
import { useLibrary } from '@/lib/catalogue';
import { plural } from '@/lib/format';
import { GUTTER, color, font } from '@/lib/theme';

const KINDS: { kind: TermKind; label: string; filter?: string }[] = [
  { kind: 'speaker', label: 'Speakers', filter: 'Find a speaker' },
  { kind: 'season', label: 'Seasons' },
  { kind: 'topic', label: 'Topics', filter: 'Find a topic' },
  { kind: 'language', label: 'Languages' },
  { kind: 'location', label: 'Centres', filter: 'Find a centre' },
  { kind: 'yr', label: 'Years' },
];

export default function Browse() {
  const { top } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const lib = useLibrary();
  const [kind, setKind] = useState<TermKind>('speaker');
  const [filter, setFilter] = useState('');
  const current = KINDS.find((k) => k.kind === kind)!;

  const terms = useMemo(() => {
    const all = lib.terms(kind);
    const sorted = kind === 'yr' ? [...all].sort((a, b) => b.name.localeCompare(a.name)) : all;
    const typed = words(filter).map((w) => ' ' + w);
    return typed.length ? sorted.filter((t) => typed.every((w) => searchKey(t.name).includes(w))) : sorted;
  }, [lib, kind, filter]);

  const speakers = kind === 'speaker';
  const columns = speakers ? Math.max(3, Math.floor(width / 130)) : 1;
  const tile = Math.floor((width - GUTTER * 2 - 16 * (columns - 1)) / columns);
  const open = (t: Term) =>
    speakers
      ? router.push({ pathname: '/speaker/[id]', params: { id: t.id } })
      : router.push({ pathname: '/list', params: { term: t.id } });

  return (
    <View style={{ flex: 1, paddingTop: top }}>
      <Txt kind="title" accessibilityRole="header" style={{ paddingHorizontal: GUTTER, paddingVertical: 10 }}>Browse</Txt>
      <ChipRow>
        {KINDS.map((k) => (
          <Chip key={k.kind} label={k.label} on={k.kind === kind} onPress={() => { setKind(k.kind); setFilter(''); }} />
        ))}
      </ChipRow>
      <FlatList
        key={`${kind}-${columns}`}
        data={terms}
        numColumns={columns}
        keyExtractor={(t) => String(t.id)}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={speakers ? 15 : 18}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 28, paddingTop: 10 }}
        columnWrapperStyle={speakers ? { gap: 16, marginBottom: 20 } : undefined}
        ListHeaderComponent={
          current.filter ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: color.high, borderRadius: 10, paddingHorizontal: 12, marginBottom: 16, gap: 8 }}>
              <Icon name="search" size={18} tint={color.muted} />
              <TextInput
                value={filter}
                onChangeText={setFilter}
                placeholder={current.filter}
                accessibilityLabel={current.filter}
                placeholderTextColor={color.muted}
                selectionColor={color.gold}
                autoCorrect={false}
                clearButtonMode="while-editing"
                style={{ flex: 1, minHeight: 44, color: color.text, fontFamily: font.body, fontSize: 15, outlineWidth: 0 }}
              />
            </View>
          ) : undefined
        }
        ListEmptyComponent={<Empty title="Nothing matches" body={`No ${current.label.toLowerCase()} match “${filter}”.`} />}
        renderItem={({ item }) => {
          const count = plural(lib.withTerm(item.id).length, 'lecture');
          return speakers ? (
            <Tap onPress={() => open(item)} accessibilityLabel={`${item.name}, ${count}`} style={{ width: tile }}>
              <Arch speaker={item} width={tile} />
              <Txt kind="small" numberOfLines={2} style={{ textAlign: 'center', marginTop: 8, color: color.text }}>{item.name}</Txt>
              <Txt kind="tiny" style={{ textAlign: 'center', color: color.faint }}>{count}</Txt>
            </Tap>
          ) : (
            <Tap
              onPress={() => open(item)}
              accessibilityLabel={`${item.name}, ${count}`}
              style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color.line, gap: 12 }}
            >
              <Txt kind="item" style={{ flex: 1 }}>{item.name}</Txt>
              <Txt kind="small">{lib.withTerm(item.id).length}</Txt>
              <Icon name="chevron-forward" size={16} tint={color.faint} />
            </Tap>
          );
        }}
      />
    </View>
  );
}
