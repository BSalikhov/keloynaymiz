import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useFeedback } from '@/shared/feedback';
import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import { CardBack } from './CardView';
import { EndDialog } from './EndDialog';
import { ROUND_MS, type Closing, type Update } from './engine';
import { Hand, type Drag } from './Hand';
import { beats, legalActions, suitOf, type Action, type Card } from './rules';
import { holds, Spots, SpotsContext, type Rect } from './spots';
import { LEAVE_MS, Table, type Leaving } from './Table';

const WRONG_MS = 1500;
const ROLE_SIGN = { attacks: '⚔️', defends: '🛡️', outNow: '✅' };
const PULL = 36; // pulling a card up this far puts it on the table
const LIFT_MS = 90; // a tapped card comes up before it flies
/** Where the moves come from: a game on this phone, or one on a friend's. */
export type Source = {
  current(): Update;
  listen(show: (update: Update) => void): () => void;
  act(action: Action): void;
};

/** The table, the hand and everything one player sees and does. */
export function Round(props: {
  source: Source;
  /** Everyone but this player, by seat. */
  nameOf(seat: number): string;
  /** A new game, so the first hand is dealt from the deck. */
  dealt: boolean;
  /** The button at the bottom left; it asks first during a game. */
  quit: { label: string; question: string; confirm: string; run(): void };
  /** At the end: another game, if this player may start one, and a way out. */
  again: (() => void) | null;
  exit: { label: string; run(): void };
  /** Covers the game while it cannot go on. */
  pause?: ReactNode;
}) {
  const { source, nameOf, dealt, quit, again, exit, pause } = props;
  const t = useText();
  const { colors, display, radius } = useTheme();
  const feedback = useFeedback();

  const [update, setUpdate] = useState(() => source.current());
  const [closing, setClosing] = useState<Closing | null>(null);
  const [spots] = useState(() => new Spots());
  const [from, setFrom] = useState<Rect | string | null>(null); // where the newest card on the table came from
  const [leaving, setLeaving] = useState<Leaving>(null);
  const [pickedUp, setPickedUp] = useState<Card[]>([]);
  const [over, setOver] = useState<'pass' | 'table' | null>(null); // what a dragged card is held above
  const [passing, setPassing] = useState(false); // the pass spot was tapped; a card is to be chosen
  const [closed, setClosed] = useState(false); // the final dialog was put away
  const zones = useRef<{ pass: Rect | null; asked: boolean }>({ pass: null, asked: false });
  const [asking, setAsking] = useState(false);
  const [either, setEither] = useState<Card | null>(null); // a trump that could beat or be passed on
  const [wrong, setWrong] = useState(0); // counts wrong cards; back to 0 once the message has been read
  const waiting = useRef<Update[]>([]); // moves that came in while a finished round is on show
  const busy = useRef(false);
  const origin = useRef<Rect | null>(null); // where this player's card was when it was played
  const me = update.view.me;

  const show = (next: Update) => {
    if (busy.current) {
      waiting.current.push(next);
      return;
    }
    const { by } = next;
    setUpdate(next);
    if (by !== null) setFrom(by === next.view.me ? (origin.current ?? 'hand') : `seat-${by}`);
    origin.current = null;
    setPassing(false);
    setOver(null);
    setEither(null);
    setWrong(0);
    if (next.closing) {
      busy.current = true;
      setClosing(next.closing);
      feedback('capture');
    } else if (by !== null) feedback('move');
  };
  const latest = useRef(show);
  useEffect(() => {
    latest.current = show;
  });
  useEffect(() => source.listen((next) => latest.current(next)), [source]);

  const view = closing?.view ?? update.view;
  const end = closing ? null : update.end;
  const finished = update.end !== null;
  const myTurn = !closing && !finished && !pause && view.turn === me;
  const meOut = !closing && view.deckCount === 0 && view.hand.length === 0 && view.table.length === 0;

  useEffect(() => {
    if (!closing) return;
    const away = setTimeout(
      () => setLeaving({ to: closing.taken ? (closing.defender === me ? 'hand' : `seat-${closing.defender}`) : 'discard' }),
      ROUND_MS - LEAVE_MS,
    );
    const timer = setTimeout(() => {
      busy.current = false;
      const mine = closing.taken && closing.defender === me;
      setPickedUp(mine ? closing.view.table.flatMap((p) => (p.beat === null ? [p.attack] : [p.attack, p.beat])) : []);
      setLeaving(null);
      setClosing(null);
      if (update.end !== null && update.end !== 'draw') feedback(update.end === me ? 'lose' : 'win');
      while (waiting.current.length && !busy.current) latest.current(waiting.current.shift()!);
    }, ROUND_MS);
    return () => {
      clearTimeout(away);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  useEffect(() => {
    if (!wrong) return;
    const timer = setTimeout(() => setWrong(0), WRONG_MS);
    return () => clearTimeout(timer);
  }, [wrong]);

  const person = (action: Action, place: Rect | null = null) => {
    if (asking || busy.current) return;
    origin.current = place;
    source.act(action);
  };

  const legal = myTurn ? legalActions(view) : [];
  const defending = view.defender === me;
  // A defender works out alone what fits, so then every card looks the same and can be tapped.
  const playable = myTurn && !defending ? new Set(legal.flatMap((a) => ('card' in a ? [a.card] : []))) : null;

  const tapCard = (card: Card) => {
    if (!myTurn || asking) return;
    const fitting = legal.filter((a) => 'card' in a && a.card === card && (!passing || a.type === 'passOn'));
    setEither(fitting.length > 1 ? card : null);
    if (fitting.length === 1) fly(fitting[0], card);
    else if (!fitting.length) setWrong((n) => n + 1);
  };

  /** Plays a card from where it is now, once it has come up a little. */
  const fly = (action: Action, card: Card, wait = LIFT_MS) =>
    setTimeout(() => void spots.find(`card-${card}`).then((place) => person(action, place)), wait);

  const drag = (card: Card, { x, y, up }: Drag) => {
    const z = zones.current;
    if (!z.asked) {
      z.asked = true;
      setEither(null);
      void spots.find('pass').then((pass) => (z.pass = pass));
    }
    const above = holds(z.pass, x, y, 8) ? 'pass' : up > PULL ? 'table' : null;
    if (above !== over) setOver(above);
  };

  const drop = (card: Card, { x, y, up }: Drag) => {
    const { pass } = zones.current;
    zones.current.asked = false;
    setOver(null);
    if (!myTurn || asking) return;
    const can = (type: Action['type']) => legal.some((a) => a.type === type && 'card' in a && a.card === card);
    if (holds(pass, x, y, 8)) {
      if (can('passOn')) fly({ type: 'passOn', card }, card, 0);
      else setWrong((n) => n + 1);
      return;
    }
    if (up <= PULL) return;
    if (!defending) {
      if (can('attack')) fly({ type: 'attack', card }, card, 0);
      return;
    }
    // On an attacking card it must beat that one; elsewhere on the table, any will do.
    // A card of the same rank that beats nothing is meant as a pass.
    const open = view.table.filter((p) => p.beat === null).map((p) => p.attack);
    void Promise.all(open.map((c) => spots.find(`table-${c}`))).then((places) => {
      const on = open.find((_, i) => holds(places[i], x, y));
      const fits = on === undefined ? can('beat') : beats(card, on, suitOf(view.trumpCard));
      if (fits) fly({ type: 'beat', card, on }, card, 0);
      else if (can('passOn')) fly({ type: 'passOn', card }, card, 0);
      else setWrong((n) => n + 1);
    });
  };

  const passable = legal.flatMap((a) => (a.type === 'passOn' ? [a.card] : []));
  const tapPass = () => {
    const card = either ?? (passable.length === 1 ? passable[0] : null);
    if (card === null) setPassing((on) => !on);
    else fly({ type: 'passOn', card }, card);
  };

  const status = closing
    ? closing.taken
      ? closing.defender === me
        ? t('youTake')
        : `${nameOf(closing.defender)} ${t('takes')}`
      : t('beaten')
    : meOut
      ? t('youOut')
      : !myTurn
        ? `${nameOf(view.turn)} ${t(view.turn === view.defender ? 'defends' : 'attacks')}…`
        : defending
          ? t(wrong ? 'wrongCard' : passing ? 'passWhich' : 'yourTurn')
          : view.table.length === 0
            ? t('youAttack')
            : t(view.taking ? 'youAdd' : 'youThrow');

  const title = t(end === 'draw' ? 'draw' : end === me ? 'youDurak' : 'youWon');
  const crowded = view.counts.length > 3; // three opponents or more: names go under the counts
  const seatName = (seat: number) => (seat === me ? t('you') : nameOf(seat));

  return (
    <SpotsContext value={spots}>
      <View style={styles.area}>
        <View style={styles.row}>
          {view.counts.slice(1).map((_, i) => {
            const seat = (me + 1 + i) % view.counts.length; // clockwise from this player
            const count = view.counts[seat];
            const gone = view.deckCount === 0 && count === 0 && view.table.length === 0;
            const role =
              end !== null
                ? null
                : gone
                  ? 'outNow'
                  : seat === view.defender
                    ? 'defends'
                    : seat === view.attacker
                      ? 'attacks'
                      : null;
            return (
              <View
                key={seat}
                ref={spots.at(`seat-${seat}`)}
                testID={`seat-${seat}`}
                role="group"
                aria-label={`${nameOf(seat)}: ${count}${role ? `, ${t(role)}` : ''}`}
                style={[
                  styles.seat,
                  crowded && styles.seatTall,
                  {
                    backgroundColor: colors.surface,
                    borderRadius: radius,
                    borderColor: !closing && !finished && view.turn === seat ? colors.accent : colors.surface,
                  },
                ]}
              >
                <View style={styles.seatCards}>
                  <CardBack width={13} />
                  <Text testID={`count-${seat}`} style={[styles.count, { color: colors.text, fontFamily: display }]}>
                    {count}
                  </Text>
                  {crowded && role && <Text style={styles.role}>{ROLE_SIGN[role]}</Text>}
                </View>
                <Body lines={1} style={styles.name}>
                  {nameOf(seat)}
                </Body>
                {!crowded && role && <Text style={styles.role}>{ROLE_SIGN[role]}</Text>}
              </View>
            );
          })}
        </View>

        <Table
          table={view.table}
          trumpCard={view.trumpCard}
          deckCount={view.deckCount}
          from={from}
          leaving={leaving}
          onPass={passable.length ? tapPass : null}
          over={over ?? (passing ? 'pass' : null)}
          beaten={view.discard.length}
        />

        <Body testID="status" style={styles.status}>
          {end === null ? status : title}
        </Body>

        <Hand
          hand={view.hand}
          trump={suitOf(view.trumpCard)}
          playable={playable}
          canDrag={myTurn && !asking}
          active={myTurn}
          raised={either}
          dealFirst={dealt}
          pickedUp={pickedUp}
          onTap={tapCard}
          onDrag={drag}
          onDrop={drop}
        />

        {asking && !finished ? (
          <View style={styles.ask}>
            <Body>{quit.question}</Body>
            <View style={styles.row}>
              <Button quiet testID="cancel-new" label={t('keepPlaying')} onPress={() => setAsking(false)} style={styles.half} />
              <Button testID="confirm-new" label={quit.confirm} onPress={quit.run} style={styles.half} />
            </View>
          </View>
        ) : either !== null && myTurn ? (
          <View style={[styles.row, crowded ? styles.gapSmall : styles.gap]}>
            <Button
              testID="beat-it"
              label={t('beatIt')}
              onPress={() => fly({ type: 'beat', card: either }, either)}
              style={styles.half}
            />
            <Button
              testID="pass-on"
              label={t('passOn')}
              onPress={() => fly({ type: 'passOn', card: either }, either)}
              style={styles.half}
            />
          </View>
        ) : (
          <View style={[styles.row, crowded ? styles.gapSmall : styles.gap]}>
            <Button
              quiet={end === null}
              testID="new-game"
              label={quit.label}
              onPress={() => (finished ? exit.run() : setAsking(true))}
              style={styles.half}
            />
            {!finished && (
              <Button
                testID={defending ? 'take' : 'done'}
                label={t(defending ? 'take' : 'done')}
                disabled={!legal.some((a) => a.type === 'take' || a.type === 'pass')}
                onPress={() => person({ type: defending ? 'take' : 'pass' })}
                style={styles.half}
              />
            )}
          </View>
        )}
        {end !== null && !closed && (
          <EndDialog
            title={title}
            winners={view.counts.flatMap((_, seat) => (seat === end ? [] : [seatName(seat)]))}
            loser={end === 'draw' ? null : seatName(end)}
            onAgain={again}
            exit={exit}
            onClose={() => setClosed(true)}
          />
        )}
        {pause && !finished && <View style={styles.pause}>{pause}</View>}
      </View>
    </SpotsContext>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, gap: 6 },
  row: { flexDirection: 'row', gap: 8 },
  half: { flex: 1, paddingHorizontal: 8 },
  seat: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 2,
    paddingVertical: 2,
    paddingHorizontal: 2,
    alignItems: 'center',
  },
  seatTall: { flexDirection: 'column', gap: 0 },
  role: { fontSize: 11, lineHeight: 16 },
  gap: { marginTop: 26 },
  gapSmall: { marginTop: 16 },
  seatCards: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  count: { fontSize: 14, lineHeight: 20 },
  name: { flexShrink: 1, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  status: { textAlign: 'center', fontSize: 12, lineHeight: 14 },
  ask: { gap: 10 },
  pause: { position: 'absolute', inset: 0, zIndex: 100 },
});
