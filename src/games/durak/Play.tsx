import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useFeedback } from '@/shared/feedback';
import { useText } from '@/shared/i18n';
import { recordStats, remove, save } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import { saveKey } from '../types';
import { chooseAction } from './ai';
import { CardBack } from './CardView';
import { EndDialog } from './EndDialog';
import { Hand, type Drag } from './Hand';
import {
  act,
  beats,
  legalActions,
  outcome,
  suitOf,
  viewOf,
  type Action,
  type Card,
  type State,
  type View as Seen,
} from './rules';
import { GAME_ID, ME, SAVE_VERSION, type Save } from './save';
import { holds, Spots, SpotsContext, type Rect } from './spots';
import { LEAVE_MS, Table, type Leaving } from './Table';

const KEY = saveKey(GAME_ID);
const THINK_MS = 750;
const FAST_MS = 350; // once the person is out
const WRONG_MS = 1500;
const ROLE_SIGN = { attacks: '⚔️', defends: '🛡️', outNow: '✅' };
const PULL = 36; // pulling a card up this far puts it on the table
const LIFT_MS = 90; // a tapped card comes up before it flies
const ROUND_MS = 1300; // how long a finished round stays on the table

/** What was on the table when a round ended, before the hands were filled up again. */
type Closing = { view: Seen; taken: boolean; defender: number };

export function Play(props: {
  initial: Save;
  /** A new game, so the first hand is dealt from the deck. */
  dealt: boolean;
  onNewGame(): void;
  onAgain(): void;
}) {
  const { initial, dealt, onNewGame, onAgain } = props;
  const { level } = initial;
  const t = useText();
  const { colors, display, radius } = useTheme();
  const feedback = useFeedback();

  const [state, setState] = useState(initial.state);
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
  // The game itself: taps can come faster than React draws.
  const live = useRef<{ state: State; closing: boolean }>({ state: initial.state, closing: false });

  const play = (action: Action, origin: Rect | null = null) => {
    const before = live.current.state;
    const next = act(before, action);
    const ended = next.last !== before.last ? next.last : null;
    live.current = { state: next, closing: ended !== null };
    setState(next);
    setFrom(before.turn === ME ? (origin ?? 'hand') : `seat-${before.turn}`);
    setPassing(false);
    setOver(null);
    setEither(null);
    setWrong(0);
    if (ended) {
      const seen = viewOf(before, ME);
      const played = 'card' in action ? action.card : null;
      setClosing({
        view: {
          ...seen,
          table: ended.table,
          hand: seen.hand.filter((c) => c !== played),
          counts: seen.counts.map((n, seat) => (played !== null && seat === before.turn ? n - 1 : n)),
        },
        taken: ended.taken,
        defender: ended.defender,
      });
    }

    const end = outcome(next);
    if (end === null) {
      void save(KEY, SAVE_VERSION, { state: next, level });
    } else {
      void remove(KEY);
      void recordStats(GAME_ID, { played: 1, won: end !== ME && end !== 'draw' ? 1 : 0 });
    }
    if (ended) feedback('capture');
    else if ('card' in action) feedback('move');
  };

  const end = closing ? null : outcome(state);
  const finished = outcome(state) !== null;
  const myTurn = !closing && !finished && state.turn === ME;
  const meOut = !closing && state.deck.length === 0 && state.hands[ME].length === 0 && state.table.length === 0;

  useEffect(() => {
    if (!closing) return;
    const away = setTimeout(
      () => setLeaving({ to: closing.taken ? (closing.defender === ME ? 'hand' : `seat-${closing.defender}`) : 'discard' }),
      ROUND_MS - LEAVE_MS,
    );
    const timer = setTimeout(() => {
      live.current.closing = false;
      const mine = closing.taken && closing.defender === ME;
      setPickedUp(mine ? closing.view.table.flatMap((p) => (p.beat === null ? [p.attack] : [p.attack, p.beat])) : []);
      setLeaving(null);
      setClosing(null);
      const result = outcome(live.current.state);
      if (result !== null && result !== 'draw') feedback(result === ME ? 'lose' : 'win');
    }, ROUND_MS);
    return () => {
      clearTimeout(away);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  useEffect(() => {
    if (closing || finished || state.turn === ME) return;
    const timer = setTimeout(() => play(chooseAction(viewOf(state, state.turn), level, Math.random)), meOut ? FAST_MS : THINK_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, closing]);

  useEffect(() => {
    if (!wrong) return;
    const timer = setTimeout(() => setWrong(0), WRONG_MS);
    return () => clearTimeout(timer);
  }, [wrong]);

  const person = (action: Action, origin: Rect | null = null) => {
    const { state: now, closing: showing } = live.current;
    if (showing || asking || now.turn !== ME) return;
    const same = (a: Action) => a.type === action.type && (!('card' in a) || !('card' in action) || a.card === action.card);
    if (legalActions(viewOf(now, ME)).some(same)) play(action, origin);
  };

  const view = closing?.view ?? viewOf(state, ME);
  const legal = myTurn ? legalActions(view) : [];
  const defending = view.defender === ME;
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
    setTimeout(() => void spots.find(`card-${card}`).then((origin) => person(action, origin)), wait);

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
  const nameOf = (seat: number) => `${t('computer')} ${seat}`;

  const status = closing
    ? closing.taken
      ? closing.defender === ME
        ? t('youTake')
        : `${nameOf(closing.defender)} ${t('takes')}`
      : t('beaten')
    : meOut
      ? t('youOut')
      : !myTurn
        ? `${nameOf(state.turn)} ${t(state.turn === state.defender ? 'defends' : 'attacks')}…`
        : defending
          ? t(wrong ? 'wrongCard' : passing ? 'passWhich' : 'yourTurn')
          : view.table.length === 0
            ? t('youAttack')
            : t(view.taking ? 'youAdd' : 'youThrow');

  const title = t(end === 'draw' ? 'draw' : end === ME ? 'youDurak' : 'youWon');
  const crowded = view.counts.length > 3; // three opponents: names go under the counts
  const seatName = (seat: number) => (seat === ME ? t('you') : nameOf(seat));

  return (
    <SpotsContext value={spots}>
      <View style={styles.area}>
        <View style={styles.row}>
          {view.counts.map((count, seat) => {
            if (seat === ME) return null;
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
                    borderColor: !closing && !finished && state.turn === seat ? colors.accent : colors.surface,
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
                <Body style={styles.name}>{nameOf(seat)}</Body>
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
            <Body>{t('newGameAsk')}</Body>
            <View style={styles.row}>
              <Button quiet testID="cancel-new" label={t('keepPlaying')} onPress={() => setAsking(false)} style={styles.half} />
              <Button testID="confirm-new" label={t('startOver')} onPress={onNewGame} style={styles.half} />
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
              label={t('newGame')}
              onPress={() => (finished ? onNewGame() : setAsking(true))}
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
            winners={state.hands.flatMap((_, seat) => (seat === end ? [] : [seatName(seat)]))}
            loser={end === 'draw' ? null : seatName(end)}
            onAgain={onAgain}
            onSetup={onNewGame}
            onClose={() => setClosed(true)}
          />
        )}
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
  name: { flexShrink: 0, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  status: { textAlign: 'center', fontSize: 12, lineHeight: 14 },
  ask: { gap: 10 },
});
