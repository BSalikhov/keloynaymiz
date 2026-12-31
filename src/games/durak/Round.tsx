import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useFeedback } from '@/shared/feedback';
import type { BoardProps } from '@/shared/friends/party';
import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import { CardBack } from './CardView';
import { EndDialog } from './EndDialog';
import { ROUND_MS, type Closing, type Update } from './engine';
import { Hand, type Drag } from './Hand';
import { beats, cardsOf, legalActions, MOST_PLAYERS, suitOf, throwersOf, type Action, type Card } from './rules';
import { holds, Spots, SpotsContext, type Rect } from './spots';
import { LEAVE_MS, Table, type Leaving } from './Table';

const WRONG_MS = 1500;
const ROLE_SIGN = { attacks: '⚔️', defends: '🛡️', outNow: '✅' };
const PULL = 36; // pulling a card up this far puts it on the table
const LIFT_MS = 90; // a tapped card comes up before it flies
/** The table, the hand and everything one player sees and does. */
export function Round(props: BoardProps<Update, Action>) {
  const { source, nameOf, dealt, quit, again, exit, pause } = props;
  const t = useText();
  const { colors, display, radius } = useTheme();
  const feedback = useFeedback();

  const [update, setUpdate] = useState(() => source.current());
  const [closing, setClosing] = useState<Closing | null>(null);
  const [spots] = useState(() => new Spots());
  const [from, setFrom] = useState(() => new Map<Card, Rect | string>()); // where each card on the table came from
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
  const origins = useRef(new Map<Card, Rect>()); // where this player's cards were when they were played
  const shown = useRef(update); // the last update put on the screen
  const me = update.view.me;

  const show = (next: Update) => {
    if (busy.current) {
      waiting.current.push(next);
      return;
    }
    const { by } = next;
    const before = shown.current;
    shown.current = next;
    setUpdate(next);
    const old = new Set(cardsOf(before.view.table));
    const fresh = cardsOf((next.closing?.view ?? next.view).table).filter((c) => !old.has(c));
    if (by !== null) {
      setFrom((was) => new Map([...was, ...fresh.map((c) => [c, by === next.view.me ? (origins.current.get(c) ?? 'hand') : `seat-${by}`] as const)]));
    }
    fresh.forEach((c) => origins.current.delete(c));
    // A card thrown in while this player is still choosing how to defend does not disturb that.
    const choosing = by !== next.view.me && !next.closing && [before, next].every((u) => u.view.defender === u.view.me);
    if (!choosing) {
      setPassing(false);
      setOver(null);
      setEither(null);
      setWrong(0);
    }
    if (next.closing) {
      busy.current = true;
      setClosing(next.closing);
      feedback('capture');
    } else if (by !== null && (fresh.length || next.view.taking !== before.view.taking)) feedback('move');
  };
  const latest = useRef(show);
  useEffect(() => {
    latest.current = show;
  });
  useEffect(() => source.listen((next) => latest.current(next)), [source]);

  const view = closing?.view ?? update.view;
  const end = closing ? null : update.end;
  const finished = update.end !== null;
  const legal = closing || finished || pause ? [] : legalActions(view);
  const canAct = legal.length > 0;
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
      setPickedUp(mine ? cardsOf(closing.view.table) : []);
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
    if (place && 'card' in action) origins.current.set(action.card, place);
    source.act(action);
  };

  const defending = view.defender === me;
  // A defender works out alone what fits, so then every card looks the same and can be tapped.
  const fits = new Set(legal.flatMap((a) => ('card' in a ? [a.card] : [])));
  const usesHand = defending ? canAct : fits.size > 0;
  const playable = usesHand && !defending ? fits : null;

  const passable = legal.flatMap((a) => (a.type === 'passOn' ? [a.card] : []));
  // Both can fall away when somebody throws in another card.
  const choosingPass = passing && passable.length > 0;
  const question = either !== null && passable.includes(either) ? either : null;

  const tapCard = (card: Card) => {
    if (!usesHand || asking) return;
    const fitting = legal.filter((a) => 'card' in a && a.card === card && (!choosingPass || a.type === 'passOn'));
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
    if (!usesHand || asking) return;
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
      const works = on === undefined ? can('beat') : beats(card, on, suitOf(view.trumpCard));
      if (works) fly({ type: 'beat', card, on }, card, 0);
      else if (can('passOn')) fly({ type: 'passOn', card }, card, 0);
      else setWrong((n) => n + 1);
    });
  };

  const tapPass = () => {
    const card = question ?? (passable.length === 1 ? passable[0] : null);
    if (card === null) setPassing(!choosingPass);
    else fly({ type: 'passOn', card }, card);
  };

  const attackers = throwersOf(view);
  // All is answered; the round goes on once this attacker adds a card or says "done".
  const asked = view.table.length > 0 && view.turn !== view.defender ? view.turn : null;

  const status = closing
    ? closing.taken
      ? closing.defender === me
        ? t('youTake')
        : `${nameOf(closing.defender)} ${t('takes')}`
      : t('beaten')
    : meOut
      ? t('youOut')
      : !usesHand && asked !== null
        ? canAct
          ? t('tapDone')
          : t('waitingFor').replace('{name}', nameOf(asked))
      : !usesHand
        ? `${nameOf(view.turn)} ${t(view.turn === view.defender ? 'defends' : 'attacks')}…`
        : defending
          ? t(wrong ? 'wrongCard' : choosingPass ? 'passWhich' : 'yourTurn')
          : view.table.length === 0
            ? t('youAttack')
            : t(view.taking ? 'youAdd' : view.turn === view.defender ? 'youMayThrow' : 'youThrow');

  const title = t(end === 'draw' ? 'draw' : end === me ? 'youDurak' : 'youWon');
  const packed = view.counts.length > 5; // five opponents: smaller still, with room for two lines of name
  const crowded = view.counts.length > 3; // three opponents or more: names go under the counts
  const seatName = (seat: number) => (seat === me ? t('you') : nameOf(seat));
  // With six players no deck is left, so the trump card is one that somebody holds.
  const holder = view.counts.length === MOST_PLAYERS ? view.known.findIndex((cards) => cards.includes(view.trumpCard)) : -1;

  return (
    <SpotsContext value={spots}>
      <View style={styles.area}>
        <View style={[styles.row, packed && styles.rowPacked]}>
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
                    : attackers.includes(seat)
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
                <View style={[styles.seatCards, packed && styles.seatCardsPacked]}>
                  <CardBack width={packed ? 10 : 13} />
                  <Text testID={`count-${seat}`} style={[styles.count, { color: colors.text, fontFamily: display }]}>
                    {count}
                  </Text>
                  {crowded && role && <Text style={styles.role}>{ROLE_SIGN[role]}</Text>}
                </View>
                <Body lines={packed ? 2 : 1} style={[styles.name, packed && styles.namePacked]}>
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
          trumpHolder={holder < 0 ? null : seatName(holder)}
          deckCount={view.deckCount}
          from={from}
          leaving={leaving}
          onPass={passable.length ? tapPass : null}
          over={over ?? (choosingPass ? 'pass' : null)}
          beaten={view.discard.length}
        />

        <Body testID="status" style={styles.status}>
          {end === null ? status : ((closed && again.status) || title)}
        </Body>

        <Hand
          hand={view.hand}
          trump={suitOf(view.trumpCard)}
          playable={playable}
          canDrag={usesHand && !asking}
          active={usesHand}
          raised={question}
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
        ) : question !== null ? (
          <View style={[styles.row, crowded ? styles.gapSmall : styles.gap]}>
            <Button
              testID="beat-it"
              label={t('beatIt')}
              onPress={() => fly({ type: 'beat', card: question }, question)}
              style={styles.half}
            />
            <Button
              testID="pass-on"
              label={t('passOn')}
              onPress={() => fly({ type: 'passOn', card: question }, question)}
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
            {end !== null && closed && (
              <Button
                testID="play-again"
                label={t('playAgain')}
                onPress={() => {
                  if (!again.asked) again.ask();
                  setClosed(false); // the dialog shows who is still waited for
                }}
                style={styles.half}
              />
            )}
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
            again={again}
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
  rowPacked: { gap: 4 },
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
  seatCardsPacked: { gap: 3 },
  count: { fontSize: 14, lineHeight: 20 },
  name: { flexShrink: 1, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  namePacked: { fontSize: 10, lineHeight: 12 },
  status: { textAlign: 'center', fontSize: 12, lineHeight: 14 },
  ask: { gap: 10 },
  pause: { position: 'absolute', inset: 0, zIndex: 100 },
});
