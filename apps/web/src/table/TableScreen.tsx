import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { teamOf, type Card, type PlayerAction, type PlayerView, type Seat } from '@tarneeba/engine';
import { REACTION_COOLDOWN, REACTIONS } from '@tarneeba/protocol';
import { CardFace, star } from '../components/Card';
import { Icon } from '../components/Icon';
import { SuitIcon, SUIT_PATHS } from '../components/Suit';
import { Button, IconButton, Sheet, Toggle } from '../components/ui';
import { botName, errorText, SUIT_KEYS, useT } from '../lib/i18n';
import { buzz, sfx } from '../lib/sound';
import { toast } from '../state/nav';
import { useOnline } from '../state/online';
import { useSettings } from '../state/settings';
import { useTable, type TableModel } from '../state/table';
import { CardLayer, DEAL_MS, placeOf } from './CardLayer';
import { layoutTable, type Place, type TableLayout } from './layout';
import { BidPanel, TrumpPanel } from './panels';
import { Scoreboard } from './Scoreboard';
import { bidNumber, SeatBadge } from './SeatBadge';

const PLACES: Place[] = [1, 2, 3, 0];

export function TableScreen() {
  const table = useTable((s) => s.table);
  return table ? <Table table={table} /> : null;
}

function Table({ table }: { table: TableModel }) {
  const { view, seats } = table;
  const { t, dir, lang } = useT();
  const floating = useTable((s) => s.floating);
  const lost = useOnline((s) => s.status === 'lost') && table.kind === 'online';
  const muted = useSettings((s) => s.muted);
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; inset: number } | null>(null);
  const [pending, setPending] = useState<Card | null>(null);
  const [open, setOpen] = useState<'menu' | 'last' | 'chat' | null>(null);
  const dealing = useDealing(view);
  useTableSounds(view);

  useLayoutEffect(() => {
    const el = root.current!;
    const measure = () => {
      const pad = getComputedStyle(el).paddingBottom;
      setSize({ w: el.clientWidth, h: el.clientHeight, inset: parseFloat(pad) || 0 });
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  const layout = useMemo(() => size && layoutTable(size.w, size.h, size.inset, view.config.mode === 'egyptian' ? 220 : 165), [size, view.config.mode]);
  useEffect(() => setPending(null), [view.version]);

  const act = async (action: PlayerAction) => {
    if (action.type === 'play') {
      setPending(action.card);
      sfx.play();
      buzz(12);
    }
    const error = await table.act(action);
    if (error) {
      setPending(null);
      if (error !== 'NOT_YOUR_TURN' && error !== 'WRONG_PHASE') toast(errorText(error));
    }
  };

  const me = view.seat;
  const mine = view.turn === me && !dealing;
  const showBoard = useDelayed(view.phase === 'handDone' || view.phase === 'gameOver', 450);
  const calls = view.phase === 'bidding' || view.phase === 'redeal';

  return (
    <div ref={root} className="felt relative h-full overflow-hidden pb-[env(safe-area-inset-bottom)]">
      {layout && (
        <>
          <Cloth layout={layout} view={view} />
          <TopBar table={table} layout={layout} onMenu={() => setOpen('menu')} onLast={() => setOpen('last')} />
          {PLACES.map((place) => {
            const seat = ((me + place) % 4) as Seat;
            const call = calls ? [...view.auction].reverse().find((a) => a.seat === seat) ?? null : null;
            const f = floating.find((x) => x.seat === seat);
            return (
              <SeatBadge key={place} place={place} info={seats[seat]} layout={layout} cards={dealing ? 0 : view.handCounts[seat]} dealer={view.dealer === seat}
                active={!dealing && view.turn === seat && ['bidding', 'trump', 'playing'].includes(view.phase)} trump={view.highBid?.seat === seat ? view.trump : null}
                lastCall={place === 0 && mine ? null : call} mode={view.config.mode} deadline={table.deadline} turnMs={table.turnMs} reaction={f && !(muted && seat !== me) ? f : null} />
            );
          })}
          <CardLayer view={view} layout={layout} dealing={dealing} pending={pending} onPlay={(card) => void act({ type: 'play', card })} />

          <div className="pointer-events-none absolute inset-x-0 z-[150] flex justify-center px-3" style={{ bottom: size!.h - layout.handTop + (layout.wide ? 14 : layout.avatar + 26) }}>
            <AnimatePresence mode="wait">
              {mine && view.phase === 'bidding' && <div key="bid" className="pointer-events-auto flex w-full justify-center"><BidPanel view={view} onAct={act} /></div>}
              {mine && view.phase === 'trump' && <div key="trump" className="pointer-events-auto flex w-full justify-center"><TrumpPanel view={view} onAct={act} /></div>}
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {view.phase === 'redeal' && (
              <motion.p key="redeal" dir={dir} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-6 z-[120] text-center font-display text-3xl text-gold-light" style={{ top: layout.center.y - 20 }}>
                {t('everyonePassed')}
              </motion.p>
            )}
            {view.phase === 'playing' && view.tricks.length === 0 && view.trick.length === 0 && <TrumpReveal key={`t${view.dealNo}`} view={view} layout={layout} />}
          </AnimatePresence>

          {table.reactionsAllowed && (
            <div className="absolute z-[140]" style={{ insetInlineEnd: 10, right: 10, top: layout.wide ? undefined : layout.handTop - 62, bottom: layout.wide ? size!.inset + 10 : undefined }}>
              <IconButton icon="chat" label={t('reactions')} onClick={() => setOpen('chat')} className="plate" />
            </div>
          )}
          {lost && (
            <div dir={dir} className="absolute inset-x-0 top-1/3 z-[200] flex justify-center">
              <p role="status" className="plate animate-pulse rounded-xl px-5 py-3 text-[15px]">{t('reconnecting')}</p>
            </div>
          )}
        </>
      )}
      <Scoreboard table={table} open={showBoard} />
      <Menu open={open === 'menu'} table={table} onClose={() => setOpen(null)} />
      <LastTrick open={open === 'last'} view={view} name={(s) => (s === me ? t('you') : seats[s].bot ? botName(seats[s].name ?? '', lang) : seats[s].name ?? '')} onClose={() => setOpen(null)} />
      <Reactions open={open === 'chat'} onClose={() => setOpen(null)} onSend={table.react} />
    </div>
  );
}

/** True while the cards for a new deal are in the air. */
function useDealing(view: PlayerView): boolean {
  const fresh = view.phase === 'bidding' && view.auction.length === 0;
  const [deal, setDeal] = useState(fresh ? view.dealNo : 0);
  const [done, setDone] = useState(0);
  if (fresh && deal !== view.dealNo && done !== view.dealNo) setDeal(view.dealNo);
  useEffect(() => {
    if (!deal) return;
    sfx.deal();
    const id = setTimeout(() => setDone(deal), DEAL_MS);
    return () => clearTimeout(id);
  }, [deal]);
  return fresh && done !== view.dealNo;
}

function useDelayed(on: boolean, ms: number): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!on) return setShown(false);
    const id = setTimeout(() => setShown(true), ms);
    return () => clearTimeout(id);
  }, [on, ms]);
  return on && shown;
}

function useTableSounds(view: PlayerView) {
  const prev = useRef(view);
  useEffect(() => {
    const p = prev.current;
    prev.current = view;
    if (p === view || p.version === view.version) return;
    const sameDeal = p.dealNo === view.dealNo;
    const latest = view.trick[view.trick.length - 1];
    if (sameDeal && view.trick.length > p.trick.length && latest.seat !== view.seat) sfx.play();
    if (view.tricks.length > p.tricks.length) sfx.collect();
    if (sameDeal && view.auction.length > p.auction.length) 'pass' in view.auction[view.auction.length - 1] ? sfx.pass() : sfx.bid();
    if (view.trump !== null && p.trump === null) sfx.trump();
    if (view.phase === 'handDone' && p.phase !== 'handDone') view.results[view.results.length - 1].points[teamOf(view.seat)] > 0 ? sfx.good() : sfx.bad();
    if (view.phase === 'gameOver' && p.phase !== 'gameOver') {
      view.winner === teamOf(view.seat) ? sfx.win() : sfx.bad();
      buzz([40, 60, 40]);
    }
    const acting = view.phase === 'bidding' || view.phase === 'trump' || view.phase === 'playing';
    if (acting && view.turn === view.seat && (p.turn !== view.seat || p.phase !== view.phase)) {
      sfx.turn();
      buzz(18);
    }
  }, [view]);
}

/** The star pressed into the felt. It carries the trump suit once one is named. */
function Cloth({ layout, view }: { layout: TableLayout; view: PlayerView }) {
  const r = layout.cardH * 1.32;
  const { x, y } = layout.center;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <rect x="7" y="7" rx="26" style={{ width: 'calc(100% - 14px)', height: 'calc(100% - 14px)' }} fill="none" stroke="#d2a544" strokeOpacity=".28" />
      <g transform={`translate(${x} ${y})`} fill="none" stroke="#f2d998">
        <path d={star(0, 0, r)} strokeOpacity=".2" />
        <path d={star(0, 0, r * 0.93)} strokeOpacity=".1" fill="#04120d" fillOpacity=".1" />
        <circle r={r * 0.6} strokeOpacity=".1" />
        {view.trump !== null && view.phase !== 'bidding' && (
          <path d={SUIT_PATHS[view.trump]} transform={`scale(${(r * 0.7) / 100}) translate(-50 -50)`} fill="#f2d998" fillOpacity=".13" stroke="none" />
        )}
      </g>
    </svg>
  );
}

function TrumpReveal({ view, layout }: { view: PlayerView; layout: TableLayout }) {
  const size = layout.cardH * 0.95;
  return (
    <motion.div className="pointer-events-none absolute z-[90] grid place-items-center rounded-full bg-ivory shadow-2xl ring-4 ring-gold" style={{ width: size, height: size, left: layout.center.x - size / 2, top: layout.center.y - size / 2 }}
      initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0.3, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
      <SuitIcon suit={view.trump!} size={size * 0.6} />
    </motion.div>
  );
}

function TopBar({ table, layout, onMenu, onLast }: { table: TableModel; layout: TableLayout; onMenu: () => void; onLast: () => void }) {
  const { t, dir, lang } = useT();
  const { view, seats } = table;
  const us = teamOf(view.seat);
  const bid = view.highBid;
  const who = bid ? seats[bid.seat] : null;
  const bidder = !bid ? '' : bid.seat === view.seat ? t('you') : who!.bot ? botName(who!.name ?? '', lang) : who!.name;
  const score = (
    <div className="plate flex h-12 items-stretch overflow-hidden rounded-xl text-center" aria-label={`${t('us')} ${view.scores[us]}, ${t('them')} ${view.scores[1 - us]}`}>
      {([us, 1 - us] as const).map((team, i) => (
        <div key={team} className={`flex min-w-[74px] items-center justify-center gap-2 px-3 ${i ? '' : 'bg-felt'}`}>
          <span className="text-[13px] text-ivory/75">{t(i ? 'them' : 'us')}</span>
          <bdi dir="ltr" className="text-xl font-bold tabular-nums">{view.scores[team]}</bdi>
        </div>
      ))}
      <div className="flex items-center bg-black/40 px-2.5 text-[13px] text-gold-light" title={t('target')}>{view.config.target}</div>
    </div>
  );
  const contract = (
    <div className="plate flex h-12 items-center gap-2 rounded-xl ps-2 pe-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ivory">
        {view.trump !== null ? <SuitIcon suit={view.trump} size={20} /> : bid?.suit != null ? <SuitIcon suit={bid.suit} size={20} /> : <span className="text-coal/40">?</span>}
      </span>
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold">{bid ? `${t('contract')} ${bidNumber(bid.tricks, view.config.mode)}` : t('bidding')}</span>
        <span dir="auto" className="block max-w-20 truncate text-[13px] text-mist">{bid ? bidder : t('hand', { n: view.handNo })}</span>
      </span>
    </div>
  );
  const tricks = (
    <button type="button" onClick={onLast} aria-label={`${t('tricks')} ${view.won[us]} – ${view.won[1 - us]}. ${t('lastTrick')}`} className="plate flex h-12 items-center gap-2 rounded-xl px-3 leading-tight transition active:scale-95">
      <span className="text-start">
        <span dir="ltr" className="block text-center text-[17px] font-semibold tabular-nums">{dir === 'rtl' ? `${view.won[1 - us]} – ${view.won[us]}` : `${view.won[us]} – ${view.won[1 - us]}`}</span>
        <span className="block text-[13px] text-mist">{t('tricks')}</span>
      </span>
      <Icon name="cards" size={20} className="text-gold-light" />
    </button>
  );
  return (
    <div dir={dir} className="absolute inset-x-0 top-0 z-[80] px-2.5 pt-[max(8px,env(safe-area-inset-top))]">
      {layout.wide ? (
        <div className="flex items-start justify-between">
          <div className="flex flex-wrap gap-2"><IconButton icon="menu" label={t('settings')} onClick={onMenu} className="plate" />{score}</div>
          <div className="flex flex-wrap justify-end gap-2">{contract}{tricks}</div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <IconButton icon="menu" label={t('settings')} onClick={onMenu} className="plate" />
            {score}
            <span className="w-11" />
          </div>
          <div className="mt-2 flex items-center justify-between">{contract}{tricks}</div>
        </>
      )}
    </div>
  );
}

function Menu({ open, table, onClose }: { open: boolean; table: TableModel; onClose: () => void }) {
  const { t } = useT();
  const s = useSettings();
  return (
    <Sheet open={open} onClose={onClose} title={t('settings')}>
      <Toggle label={t('sound')} value={s.sound} onChange={(sound) => s.set({ sound })} />
      <Toggle label={t('twoTap')} hint={t('twoTapHint')} value={s.twoTap} onChange={(twoTap) => s.set({ twoTap })} />
      <Toggle label={t('fourColour')} hint={t('fourColourHint')} value={s.fourColour} onChange={(fourColour) => s.set({ fourColour })} />
      <Toggle label={t('muteReactions')} value={s.muted} onChange={(muted) => s.set({ muted })} />
      <p className="mt-4 text-sm text-mist">{t(table.kind === 'local' ? 'leaveOfflineNote' : 'leaveOnlineNote')}</p>
      <div className="mt-3 flex gap-2.5">
        <Button tone={table.kind === 'local' ? 'dark' : 'danger'} icon="door" className="flex-1" onClick={table.leave}>{t('leaveMatch')}</Button>
        <Button className="flex-1" onClick={onClose}>{t('stay')}</Button>
      </div>
    </Sheet>
  );
}

function LastTrick({ open, view, name, onClose }: { open: boolean; view: PlayerView; name: (s: Seat) => string; onClose: () => void }) {
  const { t } = useT();
  const last = view.tricks[view.tricks.length - 1];
  const spots = ['bottom-0 left-1/2 -translate-x-1/2', 'right-0 top-1/2 -translate-y-1/2', 'top-0 left-1/2 -translate-x-1/2', 'left-0 top-1/2 -translate-y-1/2'];
  return (
    <Sheet open={open} onClose={onClose} title={t('lastTrick')}>
      {!last ? <p className="pb-4 text-mist">{t('noLastTrick')}</p> : (
        <>
          <div dir="ltr" className="relative mx-auto h-80 w-full max-w-72">
            {last.cards.map(({ seat, card }) => (
              <figure key={card} className={`absolute w-[72px] ${spots[placeOf(seat, view.seat)]}`}>
                <div className={`rounded-md ${seat === last.winner ? 'shadow-[0_0_0_3px_#f2d998,0_0_24px_rgb(242_217_152/.5)]' : ''}`} style={{ height: 102 }}><CardFace card={card} /></div>
                <figcaption dir="auto" className="mt-1 truncate text-center text-[13px] text-mist">{name(seat)}</figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-4 text-center text-gold-light">{t('wonBy', { name: name(last.winner) })}</p>
          <p className="sr-only">{t(SUIT_KEYS[view.trump!])}</p>
        </>
      )}
    </Sheet>
  );
}

let lastSent = 0;
function Reactions({ open, onClose, onSend }: { open: boolean; onClose: () => void; onSend: (id: string) => void }) {
  const { t, lang } = useT();
  const { muted, set } = useSettings();
  const send = (id: string) => {
    if (Date.now() - lastSent < REACTION_COOLDOWN) return toast(t('err_TOO_FAST'));
    lastSent = Date.now();
    sfx.pop();
    onSend(id);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('reactions')}>
      <div className="grid grid-cols-6 gap-1.5">
        {REACTIONS.filter((r) => r.emoji).map((r) => <button key={r.id} type="button" onClick={() => send(r.id)} className="h-13 rounded-xl bg-white/7 text-[28px] transition active:scale-90">{r.en}</button>)}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {REACTIONS.filter((r) => !r.emoji).map((r) => <button key={r.id} type="button" onClick={() => send(r.id)} className="min-h-12 rounded-xl bg-white/7 px-3 py-1.5 text-[15px] leading-snug transition active:scale-95">{r[lang]}</button>)}
      </div>
      <Toggle label={t('muteReactions')} value={muted} onChange={(m) => set({ muted: m })} />
    </Sheet>
  );
}
