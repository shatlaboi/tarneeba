import { animate, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { teamOf, type HandResult } from '@tarneeba/engine';
import { star } from '../components/Card';
import { SuitIcon } from '../components/Suit';
import { Button, Sheet } from '../components/ui';
import { useCountdown } from '../lib/clock';
import { botName, useT, type Key } from '../lib/i18n';
import { go } from '../state/nav';
import { useOnline } from '../state/online';
import type { TableModel } from '../state/table';
import { bidNumber } from './SeatBadge';

/** Shown between hands and at the end of the match. */
export function Scoreboard({ table, open }: { table: TableModel; open: boolean }) {
  const { t, lang } = useT();
  const { view, seats } = table;
  const wait = useCountdown(open ? table.deadline : null);
  const r = view.results[view.results.length - 1];
  if (!r) return null;
  const us = teamOf(view.seat);
  const over = view.phase === 'gameOver';
  const won = view.winner === us;
  const who = seats[r.bid.seat];
  const name = r.bid.seat === view.seat ? t('you') : who.bot ? botName(who.name ?? '', lang) : who.name ?? '';
  const bidder = teamOf(r.bid.seat);
  const special: Partial<Record<HandResult['outcome'], Key>> = { kaboot: 'kaboot', kabootBid: 'kabootBid', kabootFailed: 'kabootFailed' };
  const head = over ? t(won ? 'youWon' : 'youLost') : special[r.outcome] ? t(special[r.outcome]!) : t(r.outcome === 'made' ? 'made' : 'failed', { name });
  const good = over ? won : r.points[us] > 0;
  const isReady = table.ready[view.seat];
  const agreed = table.rematch[view.seat];

  return (
    <Sheet open={open} wide>
      {over && won && <Confetti />}
      <div className="relative pt-3 text-center">
        <motion.h2 initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }}
          className={`font-display leading-tight ${over ? 'text-5xl' : 'text-[34px]'} ${good ? 'gold-text' : 'text-ivory'}`} data-testid="round-title">
          {head}
        </motion.h2>
        <p className="mt-1.5 flex items-center justify-center gap-2 text-[15px] text-mist">
          <SuitIcon suit={r.trump} size={18} onDark />
          {over && <span>{name}:</span>}
          {t('bidLine', { bid: view.config.mode === 'egyptian' ? `${bidNumber(r.bid.tricks, 'egyptian')} (${r.bid.tricks})` : r.bid.tricks, taken: r.tricks[bidder] })}
        </p>
      </div>

      <div className="mt-5 grid gap-3">
        {([us, 1 - us] as const).map((team, i) => (
          <TeamRow key={team} label={t(i === 0 ? 'us' : 'them')} tricks={r.tricks[team]} points={r.points[team]} total={r.scores[team]} target={view.config.target} lead={i === 0} />
        ))}
      </div>

      {over && view.results.length > 1 && (
        <details className="mt-4 rounded-xl bg-black/30 px-4 py-2">
          <summary className="min-h-9 cursor-pointer content-center text-[15px] text-gold-light">{t('handByHand')}</summary>
          <table className="mt-1 w-full text-[15px] tabular-nums">
            <thead className="text-[13px] text-mist"><tr><th className="py-1 text-start font-normal">{t('contract')}</th><th className="font-normal">{t('us')}</th><th className="font-normal">{t('them')}</th></tr></thead>
            <tbody>
              {view.results.map((h) => (
                <tr key={h.hand} className="border-t border-white/8">
                  <td className="flex items-center gap-2 py-2">
                    <SuitIcon suit={h.trump} size={15} onDark /> {bidNumber(h.bid.tricks, view.config.mode)}
                    <span className="truncate text-mist">{h.bid.seat === view.seat ? t('you') : seats[h.bid.seat].bot ? botName(seats[h.bid.seat].name ?? '', lang) : seats[h.bid.seat].name}</span>
                  </td>
                  <td className="text-center"><Signed n={h.points[us]} /></td>
                  <td className="text-center"><Signed n={h.points[1 - us]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      <div className="mt-5 flex flex-wrap gap-2.5">
        {!over && (
          <Button className="flex-1" disabled={isReady} onClick={table.nextHand} data-testid="next-hand">
            {isReady ? t('waitingOthers', { n: wait ?? '' }) : wait === null ? t('nextHand') : t('nextHandIn', { n: wait })}
          </Button>
        )}
        {over && (
          <>
            <Button tone="dark" className="flex-1" onClick={table.leave}>{t('home')}</Button>
            <Button className="flex-[2]" disabled={agreed} onClick={table.playAgain}>{agreed ? t('rematchWaiting') : t('rematch')}</Button>
            {table.kind === 'online' && (
              <>
                <p className="basis-full text-center text-sm text-mist">{t('votes', { n: table.rematch.filter(Boolean).length })}</p>
                {useOnline.getState().room?.kind === 'private' && <Button tone="plain" className="basis-full" onClick={() => go('lobby')}>{t('toRoom')}</Button>}
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

const Signed = ({ n }: { n: number }) => <bdi dir="ltr" className={n < 0 ? 'text-[#ff7d86]' : n > 0 ? 'text-gold-light' : 'text-mist'}>{n > 0 ? `+${n}` : n}</bdi>;

function TeamRow({ label, tricks, points, total, target, lead }: { label: string; tricks: number; points: number; total: number; target: number; lead: boolean }) {
  const { t } = useT();
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / target) * 100))}%`;
  return (
    <div className={`rounded-xl px-4 py-3 ${lead ? 'bg-felt/70' : 'bg-black/30'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-display text-2xl">{label}</span>
        <span className="flex-1 text-sm text-mist">{t('tricks')} {tricks}</span>
        <span className="text-lg font-semibold"><Signed n={points} /></span>
        <CountUp from={total - points} to={total} className="min-w-12 text-end text-3xl font-bold tabular-nums" />
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/40">
        <motion.div className="h-full rounded-full bg-gold" initial={{ width: pct(total - points) }} animate={{ width: pct(total) }} transition={{ duration: 0.9, delay: 0.4, ease: 'easeOut' }} />
      </div>
    </div>
  );
}

function CountUp({ from, to, className }: { from: number; to: number; className: string }) {
  const [n, setN] = useState(from);
  const first = useRef(from);
  useEffect(() => {
    const run = animate(first.current, to, { duration: 0.9, delay: 0.4, ease: 'easeOut', onUpdate: (v) => setN(Math.round(v)) });
    return () => run.stop();
  }, [to]);
  return <bdi dir="ltr" className={className}>{n}</bdi>;
}

function Confetti() {
  const [bits] = useState(() => Array.from({ length: 34 }, (_, i) => ({ x: Math.random() * 100, d: Math.random() * 0.9, s: 8 + Math.random() * 12, r: Math.random() * 540, c: ['#f2d998', '#d2a544', '#b2202d', '#f8f3e6', '#1a6e52'][i % 5] })));
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      {bits.map((b, i) => (
        <motion.svg key={i} viewBox="0 0 20 20" width={b.s} height={b.s} className="absolute top-0" style={{ left: `${b.x}%` }} initial={{ y: -30, rotate: 0 }} animate={{ y: '105vh', rotate: b.r }} transition={{ duration: 2.4 + b.d, delay: b.d, ease: 'easeIn' }}>
          <path d={star(10, 10, 10)} fill={b.c} />
        </motion.svg>
      ))}
    </div>
  );
}
