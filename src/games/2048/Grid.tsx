import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/shared/theme';

import { gridColors, tileLook } from './look';
import type { Tile } from './rules';

export const SLIDE_MS = 120;
const GAP = 8;

function TileView({ tile, size, under, grow }: { tile: Tile; size: number; under: boolean; grow: boolean }) {
  const { display } = useTheme();
  const still = useReducedMotion();
  const col = tile.cell % 4;
  const row = tile.cell >> 2;
  const x = useSharedValue(col);
  const y = useSharedValue(row);
  const scale = useSharedValue(grow && !still ? 0 : 1);
  const [firstValue] = useState(tile.value);

  useEffect(() => {
    const timing = { duration: still ? 0 : SLIDE_MS };
    x.set(withTiming(col, timing));
    y.set(withTiming(row, timing));
  }, [col, row, still, x, y]);

  useEffect(() => {
    if (still) return;
    // Grow in when new; give a small bump when two tiles have joined.
    if (tile.value === firstValue) scale.set(withDelay(SLIDE_MS / 2, withTiming(1, { duration: SLIDE_MS })));
    else scale.set(withDelay(SLIDE_MS / 2, withSequence(withTiming(1.1, { duration: 70 }), withTiming(1, { duration: 90 }))));
  }, [tile.value, firstValue, still, scale]);

  const step = size + GAP;
  const position = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() * step }, { translateY: y.get() * step }, { scale: scale.get() }],
  }));
  const look = tileLook(tile.value);
  const digits = String(tile.value).length;
  return (
    <Animated.View
      testID={under ? undefined : `piece-${tile.id}`}
      style={[styles.tile, { width: size, height: size, backgroundColor: look.fill, zIndex: under ? 1 : 2 }, position]}>
      <Text
        allowFontScaling={false}
        style={{ color: look.text, fontFamily: display, fontSize: size * (digits < 3 ? 0.42 : digits === 3 ? 0.32 : digits === 4 ? 0.24 : 0.19) }}>
        {tile.value}
      </Text>
    </Animated.View>
  );
}

/** `eaten` tiles have just been merged away; they slide under the tile that took them. */
export function Grid({ tiles, eaten, label }: { tiles: Tile[]; eaten: Tile[]; label: string }) {
  const { dark } = useTheme();
  const colors = gridColors[dark ? 'dark' : 'light'];
  const [space, setSpace] = useState(0);
  // Tiles that were there from the start just show; later ones grow in.
  const [first] = useState(() => new Set(tiles.map((t) => t.id)));
  const size = Math.floor((space - GAP * 5) / 4);
  const side = size * 4 + GAP * 5;
  return (
    <View style={styles.space} onLayout={(e) => setSpace(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
      {size > 0 && (
        <View testID="board" role="img" aria-label={label} style={[styles.board, { width: side, height: side, backgroundColor: colors.board }]}>
          {Array.from({ length: 16 }, (_, i) => (
            <View key={i} style={{ width: size, height: size, borderRadius: 10, backgroundColor: colors.cell }} />
          ))}
          {[...tiles, ...eaten].map((t, i) => (
            <TileView key={t.id} tile={t} size={size} under={i >= tiles.length} grow={!first.has(t.id)} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  space: { flexGrow: 0, flexShrink: 1, width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  board: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, padding: GAP, borderRadius: 16 },
  tile: { position: 'absolute', left: GAP, top: GAP, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
