import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { CARD_RATIO, cardId, CardView, Shadow, Turning, useCardName } from './CardView';
import { rankOf, suitOf, type Card } from './rules';
import { middle, useSpots } from './spots';

/** Card width, and how much of a covered card stays free to tap. */
const ROOMY = { width: 86, share: 4.3, strip: 34 };
const TIGHT = { width: 64, share: 5.4, strip: 26 }; // for a hand too big for two rows
const LIFT = 8;
const RISE = 18; // how far a touched card comes up
const MOVE_MS = 240;
const DEAL_GAP_MS = 70;
const TURN_MS = 260;
const MOST_LEAN = 26;
/** Leans over, and settles flat again unless the finger keeps moving. */
const leaning = (deg: number) =>
  withSequence(
    withTiming(Math.max(-MOST_LEAN, Math.min(MOST_LEAN, deg)), { duration: 120 }),
    withDelay(60, withTiming(0, { duration: 320 })),
  );
const SPRING = { mass: 1, damping: 24, stiffness: 260 };

/** Suits together with colours taking turns, trumps last, low to high. */
function inOrder(hand: Card[], trump: number): Card[] {
  const suits = [0, 1, 3, 2].filter((s) => s !== trump);
  const place = (c: Card) => (suitOf(c) === trump ? 9 : suits.indexOf(suitOf(c))) * 10 + rankOf(c);
  return [...hand].sort((a, b) => place(a) - place(b));
}

/** Where a dragged card is: the finger in the window, and how far up it has been pulled. */
export type Drag = { x: number; y: number; up: number };
type Moves = {
  onTap(card: Card): void;
  onDrag(card: Card, at: Drag): void;
  onDrop(card: Card, at: Drag): void;
};

function HandCard(props: {
  card: Card;
  x: number;
  y: number;
  width: number;
  trump: boolean;
  dim: boolean;
  disabled: boolean;
  canDrag: boolean;
  raised: boolean;
  /** Width of the hand before any shrinking. */
  space: number;
  /** Where a new card comes from, and how long it waits; null puts it straight in place. */
  entrance: { from: string; delay: number } | null;
  moves: Moves;
}) {
  const { card, width, trump, dim, disabled, canDrag, raised, entrance, moves } = props;
  const nameOf = useCardName();
  const spots = useSpots();
  const still = useReducedMotion();
  const enters = entrance !== null && !still;
  const [held, setHeld] = useState(false);
  const x = useSharedValue(props.x);
  const y = useSharedValue(props.y);
  const seen = useSharedValue(enters ? 0 : 1);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const rise = useSharedValue(0);
  const leanX = useSharedValue(0); // degrees, following the finger
  const leanY = useSharedValue(0);
  // From the deck it comes face down and turns over; one picked up from the table has been seen already.
  const unseen = enters && entrance?.from === 'deck';
  const angle = useSharedValue(unseen ? 180 : 0);
  const [turning, setTurning] = useState(unseen);
  const height = useDerivedValue(() => Math.max(0, Math.min(1, -(rise.get() + dy.get()) / 110)));
  const arriving = useRef(enters);
  const dragged = useRef(false);

  useEffect(() => {
    const timing = { duration: still ? 0 : MOVE_MS, easing: Easing.out(Easing.cubic) };
    if (!arriving.current || !entrance) {
      x.set(withTiming(props.x, timing));
      y.set(withTiming(props.y, timing));
      return;
    }
    let current = true;
    void Promise.all([spots.find(entrance.from), spots.find('hand')]).then(([from, hand]) => {
      if (!current) return;
      arriving.current = false;
      seen.set(1);
      if (!from || !hand) return;
      const start = middle(from);
      const shrunk = hand.width / props.space;
      x.set((start.x - hand.x) / shrunk - width / 2);
      y.set((start.y - hand.y) / shrunk - (width * CARD_RATIO) / 2);
      x.set(withDelay(entrance.delay, withTiming(props.x, timing)));
      y.set(withDelay(entrance.delay, withTiming(props.y, timing)));
      angle.set(withDelay(entrance.delay + MOVE_MS * 0.35, withTiming(0, { duration: TURN_MS, easing: Easing.inOut(Easing.quad) })));
      setTimeout(() => current && setTurning(false), entrance.delay + MOVE_MS * 0.35 + TURN_MS + 60);
    });
    return () => {
      current = false;
    };
    // The entrance is used once, when the card first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.x, props.y]);

  useEffect(() => {
    rise.set(raised ? withSpring(-RISE, SPRING) : withSpring(0, SPRING));
  }, [raised, rise]);

  const comeBack = () => {
    setHeld(false);
    leanX.set(withTiming(0, { duration: 160 }));
    leanY.set(withTiming(0, { duration: 160 }));
    dx.set(withSpring(0, SPRING));
    dy.set(withSpring(0, SPRING));
    if (!raised) rise.set(withSpring(0, SPRING));
  };

  const pan = usePanGesture({
    enabled: canDrag,
    runOnJS: true,
    minDistance: 6,
    onBegin: () => {
      dragged.current = false;
    },
    onUpdate: (e) => {
      if (!dragged.current) setHeld(true);
      dragged.current = true;
      dx.set(e.translationX);
      dy.set(e.translationY);
      if (!still) {
        // It trails behind the finger, like a card held by its lower edge.
        leanY.set(leaning(e.velocityX / 28));
        leanX.set(leaning(-e.velocityY / 34));
      }
      moves.onDrag(card, { x: e.absoluteX, y: e.absoluteY, up: -e.translationY });
    },
    onFinalize: (e) => {
      if (!dragged.current) return;
      moves.onDrop(card, { x: e.absoluteX, y: e.absoluteY, up: -dy.get() });
      // If the drop is good, the card is on the table before this shows.
      setTimeout(comeBack, 60);
    },
  });

  const position = useAnimatedStyle(() => ({
    opacity: seen.get(),
    transform: [
      { translateX: x.get() + dx.get() },
      { translateY: y.get() + dy.get() + rise.get() },
      { rotate: `${Math.max(-12, Math.min(12, dx.get() / 12))}deg` },
    ],
  }));

  const lean = useAnimatedStyle(() => {
    const [a, b] = [leanX.get(), leanY.get()];
    // Flat cards get no third dimension at all, so that their text stays sharp.
    if (Math.abs(a) < 0.1 && Math.abs(b) < 0.1) return { transform: [{ rotate: '0deg' }] };
    return { transform: [{ perspective: width * 6 }, { rotateX: `${a}deg` }, { rotateY: `${b}deg` }] };
  });
  const gloss = useAnimatedStyle(() => ({
    opacity: Math.min(0.55, (Math.abs(leanX.get()) + Math.abs(leanY.get())) / 40),
    transform: [{ translateX: (leanY.get() / MOST_LEAN) * width * 0.8 }, { rotate: '24deg' }],
  }));
  const face = <CardView card={card} width={width} trump={trump} dim={dim} />;

  return (
    <GestureDetector gesture={pan} touchAction="none">
      <Animated.View
        ref={spots.at(`card-${card}`)}
        style={[styles.card, { width, height: width * CARD_RATIO, zIndex: held ? 50 : 1 }, position]}
      >
        <Shadow height={height} angle={angle} width={width} />
        <Animated.View style={lean}>
        <Pressable
          testID={`card-${cardId(card)}`}
          role="button"
          aria-label={nameOf(card)}
          disabled={disabled}
          onPressIn={() => rise.set(withTiming(-RISE, { duration: 90 }))}
          onPressOut={() => {
            if (!raised) rise.set(withDelay(120, withSpring(0, SPRING)));
          }}
          onPress={() => {
            if (dragged.current) dragged.current = false;
            else moves.onTap(card);
          }}
        >
          {turning ? (
            <Turning angle={angle} width={width}>
              {face}
            </Turning>
          ) : (
            face
          )}
          {held && (
            <View style={[styles.pane, { borderRadius: width * 0.13 }]}>
              <Animated.View style={[styles.gloss, { width: width * 0.42 }, gloss]} />
            </View>
          )}
        </Pressable>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** `playable` marks the cards that fit; null shows them all alike and lets any be tapped. */
export function Hand(
  props: {
    hand: Card[];
    trump: number;
    playable: Set<Card> | null;
    canDrag: boolean;
    /** Whether it is the person's turn; otherwise the cards step back. */
    active: boolean;
    raised: Card | null;
    /** Deal the first hand from the deck too, rather than just showing it. */
    dealFirst: boolean;
    /** Cards just picked up from the table; other new cards come from the deck. */
    pickedUp: Card[];
  } & Moves,
) {
  const { hand, trump, playable, canDrag, active, raised, dealFirst, pickedUp, ...moves } = props;
  const spots = useSpots();
  const [space, setSpace] = useState(0);
  const [first] = useState(() => new Set(dealFirst ? [] : hand));

  const calm = useReducedMotion();
  const front = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    front.set(withTiming(active ? 1 : 0, { duration: calm ? 0 : 200 }));
  }, [active, calm, front]);
  const stance = useAnimatedStyle(() => ({
    opacity: 0.7 + 0.3 * front.get(),
    transform: [{ scale: 0.84 + 0.16 * front.get() }],
  }));

  const fit = (look: typeof ROOMY) => {
    const width = Math.min(look.width, space / look.share);
    const perRow = Math.max(1, Math.floor((space - width) / look.strip) + 1);
    return { width, rowCount: Math.max(1, Math.ceil(hand.length / perRow)) };
  };
  const roomy = fit(ROOMY);
  const { width, rowCount } = roomy.rowCount <= 2 ? roomy : fit(TIGHT);
  const height = width * CARD_RATIO;
  const inRow = Math.ceil(hand.length / rowCount);
  const rowStep = height * 0.52;

  return (
    <Animated.View
      ref={spots.at('hand')}
      testID="hand"
      style={[{ height: space ? height + LIFT + rowStep * (rowCount - 1) : 90, transformOrigin: 'bottom' }, stance]}
      onLayout={(e) => setSpace(e.nativeEvent.layout.width)}
    >
      {space > 0 &&
        inOrder(hand, trump).map((card, i) => {
          const row = Math.floor(i / inRow);
          const count = Math.min(inRow, hand.length - row * inRow);
          const step = count > 1 ? Math.min(width + 4, (space - width) / (count - 1)) : 0;
          const left = (space - (step * (count - 1) + width)) / 2;
          const can = playable === null || playable.has(card);
          return (
            <HandCard
              key={card}
              card={card}
              x={left + (i % inRow) * step}
              y={row * rowStep + (playable !== null && can ? 0 : LIFT)}
              width={width}
              trump={suitOf(card) === trump}
              dim={!can}
              disabled={!can}
              canDrag={canDrag && can}
              raised={raised === card}
              space={space}
              entrance={
                first.has(card)
                  ? null
                  : {
                      from: pickedUp.includes(card) ? 'hand' : 'deck',
                      delay: pickedUp.includes(card) ? 0 : (i % 6) * DEAL_GAP_MS,
                    }
              }
              moves={moves}
            />
          );
        })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', left: 0, top: 0 },
  pane: { position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' },
  gloss: { position: 'absolute', top: '-30%', left: '30%', height: '160%', backgroundColor: 'rgba(255,255,255,0.75)', boxShadow: '0 0 16px 8px rgba(255,255,255,0.6)' },
});
