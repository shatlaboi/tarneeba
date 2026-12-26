import { AnimatePresence, motion } from 'framer-motion';
import { REACTIONS, type SeatInfo } from '@tarneeba/protocol';
import type { AuctionEntry, Mode, Suit } from '@tarneeba/engine';
import { Avatar } from '../components/Avatar';
import { CardBack } from '../components/Card';
import { SuitIcon } from '../components/Suit';
import { botName, useT } from '../lib/i18n';
import type { Place, TableLayout } from './layout';

export const bidNumber = (tricks: number, mode: Mode) => (mode === 'egyptian' ? tricks - 6 : tricks);

interface Props {
  place: Place;
  info: SeatInfo;
  layout: TableLayout;
  cards: number;
  active: boolean;
  dealer: boolean;
  /** Set for the player holding the contract. */
  trump: Suit | null;
  lastCall: AuctionEntry | null;
  mode: Mode;
  deadline: number | null;
  turnMs: number | null;
  reaction: { key: number; id: string } | null;
}

export function SeatBadge({ place, info, layout, cards, active, dealer, trump, lastCall, mode, deadline, turnMs, reaction }: Props) {
  const { t, lang, dir } = useT();
  const { avatar: size } = layout;
  const { x, y } = layout.seats[place];
  const name = info.bot ? botName(info.name ?? '', lang) : info.name;
  const r = 47;
  const round = 2 * Math.PI * r;
  const left = deadline && turnMs ? Math.max(0, Math.min(turnMs, deadline - Date.now())) : 0;
  // Bubbles open toward the middle of the table so they never leave the screen.
  const bubbleSide = place === 1 ? 'right-0' : place === 3 || place === 0 ? 'left-0' : 'left-1/2 -translate-x-1/2';

  return (
    <div className="absolute z-[70]" style={{ left: x - size / 2, top: y - size / 2, width: size, height: size }} data-seat={place}>
      {place !== 0 && <HeldCards count={cards} place={place} size={size} />}
      <div className={`relative h-full w-full transition-opacity ${info.connected && !info.away ? '' : 'opacity-55'}`}>
        <div className="absolute inset-0 rounded-full shadow-[0_4px_14px_rgb(0_0_0/.5)]" />
        <Avatar id={info.avatar} className="h-full w-full" />
        <svg viewBox="0 0 100 100" className="absolute -inset-[7%] h-[114%] w-[114%] -rotate-90">
          <circle cx="50" cy="50" r={r} fill="none" stroke={active ? '#00000066' : '#8a6420'} strokeWidth={active ? 6 : 2.5} />
          {active && left > 0 && (
            <motion.circle key={deadline} cx="50" cy="50" r={r} fill="none" strokeWidth="6" strokeLinecap="round" strokeDasharray={round}
              initial={{ strokeDashoffset: round * (1 - left / turnMs!), stroke: '#f2d998' }}
              animate={{ strokeDashoffset: round, stroke: ['#f2d998', '#f2d998', '#f0525f'] }}
              transition={{ duration: left / 1000, ease: 'linear' }} />
          )}
          {active && !left && (
            <circle cx="50" cy="50" r={r} fill="none" stroke="#f2d998" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${round * 0.3} ${round * 0.7}`} className="origin-center animate-[spin_1.6s_linear_infinite]" />
          )}
        </svg>
        {active && <span className="absolute -inset-[7%] animate-pulse rounded-full shadow-[0_0_22px_4px_rgb(242_217_152/.45)]" />}
        {dealer && (
          <span className="absolute -end-1 -top-1 h-[34%] w-[24%] rotate-12 overflow-hidden rounded-[3px] shadow-md" title="Dealer">
            <CardBack />
          </span>
        )}
        {trump !== null && (
          <span className="absolute -start-1 -top-1 grid size-[38%] place-items-center rounded-full bg-ivory shadow-md ring-2 ring-gold">
            <SuitIcon suit={trump} size={size * 0.24} />
          </span>
        )}
      </div>
      <div dir="auto" className="absolute left-1/2 top-[86%] max-w-24 -translate-x-1/2 truncate rounded-md bg-coal/90 px-2 py-0.5 text-center text-[13px] leading-tight text-ivory ring-1 ring-gold/35">
        {info.away || !info.connected ? t(info.connected ? 'away' : 'offline') : name}
      </div>

      <AnimatePresence>
        {lastCall && !reaction && (
          <motion.div key={'pass' in lastCall ? 'pass' : `${lastCall.tricks}${lastCall.suit}`} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }}
            className={`absolute z-10 ${bubbleSide} ${place === 0 ? 'bottom-[112%]' : 'top-[128%]'}`}>
            {'pass' in lastCall ? (
              <span className="block whitespace-nowrap rounded-lg bg-coal/90 px-2.5 py-1 text-sm text-mist">{t('passed')}</span>
            ) : (
              <span dir="ltr" className="gold-face flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-lg font-bold">
                {bidNumber(lastCall.tricks, mode)}
                {lastCall.suit !== null && <SuitIcon suit={lastCall.suit} size={16} />}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {reaction && <Bubble key={reaction.key} id={reaction.id} side={bubbleSide} up={place === 0} lang={lang} dir={dir} />}
      </AnimatePresence>
    </div>
  );
}

function Bubble({ id, side, up, lang, dir }: { id: string; side: string; up: boolean; lang: 'ar' | 'en'; dir: 'rtl' | 'ltr' }) {
  const r = REACTIONS.find((x) => x.id === id);
  if (!r) return null;
  return (
    <motion.div dir={dir} initial={{ scale: 0.3, opacity: 0, y: up ? 24 : -10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, y: -26 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}
      className={`absolute z-20 ${side} ${up ? 'bottom-[112%]' : 'top-[104%]'} ${r.emoji ? 'text-5xl drop-shadow-lg' : 'w-max max-w-44 rounded-2xl bg-ivory px-3.5 py-2 text-[15px] font-semibold leading-snug text-[#21180a] shadow-xl'}`}>
      {r[lang]}
    </motion.div>
  );
}

/** Backs fanned out behind the portrait, pointing at the middle of the table. */
function HeldCards({ count, place, size }: { count: number; place: Place; size: number }) {
  const w = size * 0.36;
  const base = place === 2 ? 180 : place === 1 ? -90 : 90;
  return (
    <div className="absolute left-1/2 top-1/2">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="absolute transition-transform duration-300" style={{ width: w, height: w * 1.42, left: -w / 2, top: -w * 0.71, transform: `rotate(${base + (i - (count - 1) / 2) * 10.5}deg) translateY(${-size * 0.56}px)` }}>
          <CardBack className="h-full w-full shadow-sm" />
        </div>
      ))}
    </div>
  );
}
