import { AnimatePresence, motion, type Transition } from 'framer-motion';
import { memo, useEffect, useState } from 'react';
import { cardName, legalCards, suitOf, trickWinner, type Card, type PlayerView, type Seat } from '@tarneeba/engine';
import { CardBack, CardFace } from '../components/Card';
import { SUIT_KEYS, useT } from '../lib/i18n';
import { buzz, sfx } from '../lib/sound';
import { toast } from '../state/nav';
import { useSettings } from '../state/settings';
import type { Place, Spot, TableLayout } from './layout';

export const placeOf = (seat: Seat, me: Seat) => ((seat - me + 4) % 4) as Place;
const SPRING: Transition = { type: 'spring', stiffness: 330, damping: 30, mass: 0.8 };
/** Seconds between rounds of the deal, and the deal's full length in ms. */
const ROUND = 0.105;
export const DEAL_MS = 1900;

interface Props {
  view: PlayerView;
  layout: TableLayout;
  dealing: boolean;
  /** Sent to the server but not yet confirmed: already drawn on the table. */
  pending: Card | null;
  onPlay: (card: Card) => void;
}

export function CardLayer({ view, layout, dealing, pending, onPlay }: Props) {
  const { t } = useT();
  const twoTap = useSettings((s) => s.twoTap);
  const [raised, setRaised] = useState<Card | null>(null);
  const [dragged, setDragged] = useState<Card | null>(null);
  const me = view.seat;
  const myTurn = view.phase === 'playing' && view.turn === me && pending === null;
  const legal = myTurn ? legalCards(view.hand, view.trick) : null;
  useEffect(() => setRaised(null), [view.version]);

  const hand = view.hand.filter((c) => c !== pending);
  const trick = pending !== null && !view.trick.some((p) => p.card === pending) ? [...view.trick, { seat: me, card: pending }] : view.trick;
  const winner = view.phase === 'trickDone' ? trickWinner(view.trick, view.trump).card : null;
  const last = view.tricks[view.tricks.length - 1];
  const winnerSeat = layout.seats[last ? placeOf(last.winner, me) : 0];
  const collectTo = { x: winnerSeat.x - layout.cardW / 2, y: winnerSeat.y - layout.cardH / 2 };
  const dealer = layout.seats[placeOf(view.dealer, me)];
  const from = { x: dealer.x - layout.cardW / 2, y: dealer.y - layout.cardH / 2 };

  const attempt = (card: Card, dropped = false) => {
    if (!legal) return;
    if (!legal.includes(card)) {
      sfx.no();
      buzz(30);
      toast(t('mustFollow', { suit: t(SUIT_KEYS[suitOf(view.trick[0].card)]) }));
      return;
    }
    if (twoTap && !dropped && raised !== card) {
      setRaised(card);
      sfx.pop();
      return;
    }
    onPlay(card);
  };

  return (
    <div className="absolute inset-0" dir="ltr">
      <AnimatePresence custom={collectTo}>
        {/* One list, so a card keeps its identity as it moves from the hand to the table. */}
        {[...hand.map((card, i) => {
          const spot = layout.fan(hand.length, i);
          const playable = !!legal?.includes(card);
          const lift = raised === card ? layout.cardH * 0.26 : playable ? layout.cardH * 0.08 : 0;
          return (
            <Placed key={`${view.dealNo}-${card}`} spot={{ ...spot, y: spot.y - lift }} z={dragged === card ? 200 : 10 + i} layout={layout} collectTo={collectTo}
              start={dealing ? { ...from, rotate: 160, scale: 0.4 } : undefined} delay={dealing ? 0.05 + i * ROUND : 0}>
              <motion.div
                role="button"
                aria-label={cardName(card)}
                aria-disabled={!playable}
                data-card={cardName(card)}
                data-playable={playable || undefined}
                tabIndex={playable ? 0 : -1}
                className="h-full w-full touch-none rounded-[8%]"
                style={{ cursor: playable ? 'grab' : 'default' }}
                drag={playable}
                dragSnapToOrigin
                dragMomentum={false}
                dragElastic={1}
                whileDrag={{ scale: 1.12 }}
                onDragStart={() => setDragged(card)}
                onDragEnd={(_, info) => {
                  setDragged(null);
                  if (info.offset.y < -layout.cardH * 0.45) attempt(card, true);
                }}
                onTap={() => dragged === null && attempt(card)}
              >
                <Flip faceDown={dealing} delay={0.3 + i * ROUND}>
                  <CardFace card={card} />
                </Flip>
                <span className={`pointer-events-none absolute inset-0 rounded-[8%] transition duration-200 ${legal && !playable ? 'bg-[#04120d]/55' : ''} ${playable ? 'shadow-[0_0_0_1.5px_#f2d998,0_0_14px_rgb(242_217_152/.5)]' : ''}`} />
              </motion.div>
            </Placed>
          );
        }),
        ...trick.map(({ seat, card }, i) => {
          const place = placeOf(seat, me);
          const s = layout.seats[place];
          const won = winner === card;
          const spot = layout.trick(place);
          return (
            <Placed key={`${view.dealNo}-${card}`} spot={won ? { ...spot, scale: spot.scale * 1.12, rotate: 0 } : spot} z={won ? 120 : 100 + i} layout={layout} collectTo={collectTo}
              start={place === 0 ? undefined : { x: s.x - layout.cardW / 2, y: s.y - layout.cardH / 2, rotate: place === 2 ? 180 : place === 1 ? -90 : 90, scale: 0.4 }}>
              <Flip faceDown={place !== 0} delay={0.04}>
                <CardFace card={card} />
              </Flip>
              <span className={`pointer-events-none absolute inset-0 rounded-[8%] transition duration-300 ${winner !== null && !won ? 'bg-[#04120d]/45' : ''} ${won ? 'shadow-[0_0_0_2.5px_#f2d998,0_0_30px_6px_rgb(242_217_152/.65)]' : ''}`} />
            </Placed>
          );
        })]}
      </AnimatePresence>
      {dealing && <DealFlight key={view.dealNo} layout={layout} dealer={placeOf(view.dealer, me)} />}
    </div>
  );
}

function Placed({ spot, start, delay = 0, z, layout, collectTo, children }: {
  spot: Spot; start?: Spot; delay?: number; z: number; layout: TableLayout; collectTo: { x: number; y: number }; children: React.ReactNode;
}) {
  return (
    <motion.div
      className="absolute left-0 top-0 rounded-[8%] shadow-[0_3px_10px_rgb(0_0_0/.38)]"
      style={{ width: layout.cardW, height: layout.cardH, zIndex: z }}
      custom={collectTo}
      variants={{
        collect: (to: { x: number; y: number }) => ({ ...to, scale: 0.28, rotate: 200, opacity: 0, transition: { duration: 0.42, ease: [0.5, 0, 0.75, 0.4], opacity: { delay: 0.28, duration: 0.14 } } }),
      }}
      initial={start ? { ...start } : false}
      animate={{ ...spot, opacity: 1 }}
      exit="collect"
      transition={{ ...SPRING, delay }}
    >
      {children}
    </motion.div>
  );
}

const Flip = memo(function Flip({ faceDown, delay, children }: { faceDown: boolean; delay: number; children: React.ReactNode }) {
  // Only the first render decides whether the card turns over.
  const [turns] = useState(faceDown);
  if (!turns) return <>{children}</>;
  return (
    <div className="h-full w-full" style={{ perspective: 700 }}>
      <motion.div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }} initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ duration: 0.3, delay }}>
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>{children}</div>
        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}><CardBack /></div>
      </motion.div>
    </div>
  );
});

/** Face-down cards flying from the dealer to the other three players. */
function DealFlight({ layout, dealer }: { layout: TableLayout; dealer: Place }) {
  const w = layout.cardW * 0.5;
  const at = (p: Place) => ({ x: layout.seats[p].x - w / 2, y: layout.seats[p].y - (w * 1.42) / 2 });
  return (
    <>
      {Array.from({ length: 39 }, (_, i) => {
        const place = ((i % 3) + 1) as Place;
        return (
          <motion.div key={i} className="absolute left-0 top-0" style={{ width: w, height: w * 1.42, zIndex: 60 }}
            initial={{ ...at(dealer), opacity: 0, rotate: 0 }} animate={{ ...at(place), opacity: [0, 1, 1, 0], rotate: 260 }}
            transition={{ duration: 0.36, delay: Math.floor(i / 3) * ROUND + (i % 3) * 0.028, ease: 'easeOut' }}>
            <CardBack />
          </motion.div>
        );
      })}
    </>
  );
}
