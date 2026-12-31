import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { boardColors } from './look';
import { squareName } from './mode';

/** A piece on its way: the squares still to visit, and how long each step takes. */
export type Slide = { id: number; path: number[]; stepMs: number };
type Placed = { id: number; cell: number };

function MovingPiece(props: { cell: number; size: number; flipped: boolean; slide: Slide | null; faded: boolean; children: ReactNode }) {
  const { cell, size, flipped, slide, faded, children } = props;
  const place = (c: number) => (flipped ? 63 - c : c);
  const x = useSharedValue(place(cell) % 8);
  const y = useSharedValue(place(cell) >> 3);

  useEffect(() => {
    const spot = (c: number) => (flipped ? 63 - c : c);
    if (!slide || slide.stepMs === 0) {
      const to = spot(slide?.path.at(-1) ?? cell);
      x.set(to % 8);
      y.set(to >> 3);
      return;
    }
    const timing = { duration: slide.stepMs, easing: Easing.inOut(Easing.quad) };
    x.set(withSequence(...slide.path.map((c) => withTiming(spot(c) % 8, timing))));
    y.set(withSequence(...slide.path.map((c) => withTiming(spot(c) >> 3, timing))));
  }, [slide, cell, flipped, x, y]);

  const position = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * size }, { translateY: y.get() * size }] }));
  return (
    <Animated.View
      style={[styles.piece, { width: size, height: size, zIndex: slide ? 2 : 1, opacity: faded ? 0.35 : 1 }, position]}>
      {children}
    </Animated.View>
  );
}

/** The eight by eight board. What stands on it and how squares are marked is up to the game. */
export function Board<Piece extends Placed>(props: {
  /** The position in words, for screen readers and tests. */
  label: string;
  pieces: Piece[];
  draw(piece: Piece): ReactNode;
  flipped: boolean;
  slides: Slide[];
  /** Cells of pieces that are being taken. */
  faded: number[];
  /** What a square says and shows under its piece; null for a square that is never used. */
  square(cell: number, name: string, piece: Piece | undefined): { label: string; marks: ReactNode } | null;
  onTap(cell: number): void;
  /** Lies over the board. */
  children?: ReactNode;
}) {
  const { label, pieces, draw, flipped, slides, faded, square, onTap, children } = props;
  const [space, setSpace] = useState<number | null>(null);
  const size = space === null ? 0 : Math.floor((space - FRAME * 2) / 8);
  const at = new Map(pieces.map((p) => [p.cell, p]));

  return (
    <View
      style={styles.space}
      onLayout={(e) => setSpace(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
      {size > 0 && (
        <View
          testID="board"
          role="group"
          aria-label={label}
          style={[styles.frame, { width: size * 8 + FRAME * 2, height: size * 8 + FRAME * 2 }]}>
          <View style={{ width: size * 8, height: size * 8 }}>
            <View style={styles.squares}>
              {Array.from({ length: 64 }, (_, i) => {
                const cell = flipped ? 63 - i : i;
                const dark = ((cell >> 3) + cell) % 2 === 1;
                const style = [{ width: size, height: size }, { backgroundColor: dark ? boardColors.dark : boardColors.light }];
                const name = squareName(cell);
                const shown = square(cell, name, at.get(cell));
                if (!shown) return <View key={cell} style={style} />;
                return (
                  <Pressable key={cell} testID={`cell-${name}`} role="button" aria-label={shown.label} onPress={() => onTap(cell)} style={style}>
                    {shown.marks}
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.pieces}>
              {pieces.map((p) => (
                <MovingPiece
                  key={p.id}
                  cell={p.cell}
                  size={size}
                  flipped={flipped}
                  slide={slides.find((s) => s.id === p.id) ?? null}
                  faded={faded.includes(p.cell)}>
                  {draw(p)}
                </MovingPiece>
              ))}
            </View>
          </View>
          {children}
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
});
