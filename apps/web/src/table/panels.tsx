import { motion } from 'framer-motion';
import { useState } from 'react';
import { legalBids, SUITS, suitOf, type PlayerAction, type PlayerView, type Suit } from '@tarneeba/engine';
import { SuitIcon } from '../components/Suit';
import { Button } from '../components/ui';
import { SUIT_KEYS, useT } from '../lib/i18n';
import { sfx } from '../lib/sound';
import { bidNumber } from './SeatBadge';

const LEVELS = [7, 8, 9, 10, 11, 12, 13];

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  const { dir } = useT();
  return (
    <motion.section dir={dir} aria-label={title} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className="plate w-full max-w-md rounded-2xl p-3">
      <h2 className="mb-2.5 text-center text-[15px] font-medium text-gold-light">{title}</h2>
      {children}
    </motion.section>
  );
}

export function BidPanel({ view, onAct }: { view: PlayerView; onAct: (a: PlayerAction) => void }) {
  const { t } = useT();
  const { mode } = view.config;
  const legal = legalBids(view.highBid, mode);
  const [wanted, setLevel] = useState(7);
  const [suit, setSuit] = useState<Suit | null>(null);
  const egyptian = mode === 'egyptian';
  const allowed = (tricks: number, s?: Suit) => legal.some((o) => o.tricks === tricks && (s === undefined || o.suit === s));
  // A level that has since been outbid falls back to the lowest one still open.
  const level = allowed(wanted) ? wanted : legal[0]?.tricks ?? 7;
  const chosen = suit !== null && allowed(level, suit) ? suit : null;
  const count = (s: Suit) => view.hand.filter((c) => suitOf(c) === s).length;

  return (
    <Panel title={t(egyptian ? 'chooseLevel' : 'yourBid')}>
      <div dir="ltr" className="grid grid-cols-7 gap-1.5">
        {LEVELS.map((n) => (
          <button key={n} type="button" disabled={!allowed(n)} data-bid={n} aria-pressed={egyptian ? level === n : undefined}
            onClick={() => (egyptian ? (setLevel(n), sfx.pop()) : onAct({ type: 'bid', tricks: n }))}
            className={`h-12 rounded-lg text-xl font-semibold transition active:scale-90 disabled:opacity-25 ${!egyptian || level === n ? 'gold-face' : 'bg-white/8 text-ivory'}`}>
            {bidNumber(n, mode)}
          </button>
        ))}
      </div>
      {egyptian && (
        <div dir="ltr" className="mt-1.5 grid grid-cols-4 gap-1.5">
          {SUITS.map((s) => (
            <button key={s} type="button" disabled={!allowed(level, s)} aria-pressed={chosen === s} aria-label={t(SUIT_KEYS[s])} data-suit={s} onClick={() => { setSuit(s); sfx.pop(); }}
              className={`flex h-12 items-center justify-center gap-1.5 rounded-lg transition active:scale-95 disabled:opacity-25 ${chosen === s ? 'bg-ivory text-coal ring-2 ring-gold' : 'bg-white/8 text-ivory'}`}>
              <SuitIcon suit={s} size={24} onDark={chosen !== s} />
              <span className="text-sm opacity-70">{count(s)}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <button type="button" data-bid="pass" onClick={() => onAct({ type: 'pass' })} className="h-12 flex-1 rounded-lg bg-white/10 text-[17px] font-medium text-ivory transition active:scale-[.97]">
          {t('pass')}
        </button>
        {egyptian && (
          <Button disabled={chosen === null} data-bid="confirm" onClick={() => onAct({ type: 'bid', tricks: level, suit: chosen! })} className="flex-[2] rounded-lg">
            <span>{t('bidButton', { n: bidNumber(level, mode) })}</span>
            {chosen !== null && <SuitIcon suit={chosen} size={20} />}
          </Button>
        )}
      </div>
    </Panel>
  );
}

export function TrumpPanel({ view, onAct }: { view: PlayerView; onAct: (a: PlayerAction) => void }) {
  const { t } = useT();
  return (
    <Panel title={t('chooseTrump')}>
      <div dir="ltr" className="grid grid-cols-4 gap-2">
        {SUITS.map((s) => (
          <button key={s} type="button" data-suit={s} onClick={() => onAct({ type: 'trump', suit: s })} className="flex flex-col items-center gap-1 rounded-xl bg-ivory pt-3 pb-2 text-coal shadow-[inset_0_-3px_0_#cfc4a8] transition active:scale-95">
            <SuitIcon suit={s} size={38} />
            <span className="text-[13px] font-medium">{t(SUIT_KEYS[s])} <bdi>{view.hand.filter((c) => suitOf(c) === s).length}</bdi></span>
          </button>
        ))}
      </div>
    </Panel>
  );
}
