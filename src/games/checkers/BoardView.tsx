import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { useText } from '@/shared/i18n';

import { boardColors, PieceView } from './PieceView';
import type { Piece } from './rules';

export const squareName = (cell: number) => 'abcdefgh'[cell % 8] + (8 - (cell >> 3));

/** A piece on its way: the squares still to visit, and how long each step takes. */
export type Slide = { id: number; path: number[]; stepMs: number };

function MovingPiece(props: { piece: Piece; size: number; flipped: boolean; slide: Slide | null; faded: boolean }) {
  const { piece, size, flipped, slide, faded } = props;
  const place = (cell: number) => (flipped ? 63 - cell : cell);
  const x = useSharedValue(place(piece.cell) % 8);
  const y = useSharedValue(place(piece.cell) >> 3);

  useEffect(() => {
    const spot = (cell: number) => (flipped ? 63 - cell : cell);
    if (!slide || slide.stepMs === 0) {
      const to = spot(slide?.path.at(-1) ?? piece.cell);
      x.set(to % 8);
      y.set(to >> 3);
      return;
    }
    const timing = { duration: slide.stepMs, easing: Easing.inOut(Easing.quad) };
    x.set(withSequence(...slide.path.map((c) => withTiming(spot(c) % 8, timing))));
    y.set(withSequence(...slide.path.map((c) => withTiming(spot(c) >> 3, timing))));
  }, [slide, piece.cell, flipped, x, y]);

  const position = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * size }, { translateY: y.get() * size }] }));
  return (
    <Animated.View
      style={[styles.piece, { width: size, height: size, zIndex: slide ? 2 : 1, opacity: faded ? 0.35 : 1 }, position]}>
      <PieceView side={piece.side} king={piece.king} />
    </Animated.View>
  );
}

export function BoardView(props: {
  pieces: Piece[];
  flipped: boolean;
  slide: Slide | null;
  selected: number | null;
  targets: number[];
  must: number[];
  last: number[];
  faded: number[];
  onTap(cell: number): void;
}) {
  const { pieces, flipped, slide, selected, targets, must, last, faded, onTap } = props;
  const t = useText();
  const [space, setSpace] = useState<number | null>(null);
  const size = space === null ? 0 : Math.floor((space - FRAME * 2) / 8);

  const at = new Map(pieces.map((p) => [p.cell, p]));
  const list = (side: string) =>
    pieces
      .filter((p) => p.side === side)
      .map((p) => (p.king ? 'K' : '') + squareName(p.cell))
      .join(',');

  return (
    <View
      style={styles.space}
      onLayout={(e) => setSpace(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
      {size > 0 && (
        <View
          testID="board"
          role="group"
          aria-label={`w:${list('w')} b:${list('b')}`}
          style={[styles.frame, { width: size * 8 + FRAME * 2, height: size * 8 + FRAME * 2 }]}>
          <View style={{ width: size * 8, height: size * 8 }}>
            <View style={styles.squares}>
              {Array.from({ length: 64 }, (_, i) => {
                const cell = flipped ? 63 - i : i;
                const dark = ((cell >> 3) + cell) % 2 === 1;
                const color = { backgroundColor: dark ? boardColors.dark : boardColors.light };
                if (!dark) return <View key={cell} style={[{ width: size, height: size }, color]} />;
                const name = squareName(cell);
                const piece = at.get(cell);
                return (
                  <Pressable
                    key={cell}
                    testID={`cell-${name}`}
                    role="button"
                    aria-label={piece ? `${name}, ${t(piece.side === 'w' ? 'white' : 'black')}` : name}
                    onPress={() => onTap(cell)}
                    style={[{ width: size, height: size }, color]}>
                    {(last.includes(cell) || cell === selected) && (
                      <View style={[styles.tint, { opacity: cell === selected ? 0.55 : 0.22 }]} />
                    )}
                    {must.includes(cell) && <View testID={`must-${name}`} style={styles.must} />}
                    {targets.includes(cell) && <View testID={`target-${name}`} style={styles.target} />}
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.pieces}>
              {pieces.map((p) => (
                <MovingPiece
                  key={p.id}
                  piece={p}
                  size={size}
                  flipped={flipped}
                  slide={slide?.id === p.id ? slide : null}
                  faded={faded.includes(p.cell)}
                />
              ))}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const FRAME = 6;

const styles = StyleSheet.create({
  space: { flexGrow: 0, flexShrink: 1, width: '100%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { padding: FRAME, borderRadius: 12, backgroundColor: boardColors.frame },
  squares: { flexDirection: 'row', flexWrap: 'wrap' },
  pieces: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  piece: { position: 'absolute', left: 0, top: 0 },
  tint: { position: 'absolute', inset: 0, backgroundColor: boardColors.mark },
  must: { position: 'absolute', inset: 1, borderWidth: 3, borderRadius: 999, borderColor: boardColors.mark },
  target: { position: 'absolute', inset: '35%', borderRadius: 999, backgroundColor: boardColors.mark },
});
