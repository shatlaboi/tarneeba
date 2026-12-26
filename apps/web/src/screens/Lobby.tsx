import { useState } from 'react';
import type { Seat } from '@tarneeba/engine';
import type { SeatInfo } from '@tarneeba/protocol';
import { Avatar } from '../components/Avatar';
import { star } from '../components/Card';
import { Icon } from '../components/Icon';
import { Button, Page, Sheet } from '../components/ui';
import { botName, useT } from '../lib/i18n';
import { toast } from '../state/nav';
import { inviteLink, leaveRoom, roomAsk, useOnline } from '../state/online';
import { useSettings } from '../state/settings';
import { RoomRules } from './RoomRules';

export function Lobby() {
  const { t, lang } = useT();
  const { room, status } = useOnline();
  const saveSettings = useSettings((s) => s.set);
  const [picked, setPicked] = useState<Seat | null>(null);
  const [rules, setRules] = useState(false);
  if (!room) return null;
  const isHost = room.host === room.you;
  const full = room.seats.every((s) => s.name !== null);
  const over = room.stage === 'over';
  const link = inviteLink(room.code);
  const text = t('inviteText', { code: room.code, url: link });
  const nameOf = (s: SeatInfo) => (s.bot ? botName(s.name ?? '', lang) : s.name);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast(t('copied'));
    } catch {
      toast(link, 6000);
    }
  };
  const tap = (seat: Seat) => {
    const s = room.seats[seat];
    if (seat === room.you) return;
    if (isHost) setPicked(seat);
    else if (s.name === null || s.bot) void roomAsk.sit(seat);
  };
  const chosen = picked === null ? null : room.seats[picked];
  const pick = (job: Promise<unknown>) => {
    setPicked(null);
    void job;
  };

  return (
    <Page title={t('roomCode')} onBack={() => void leaveRoom()}
      footer={isHost ? (
        <div className="flex gap-2.5">
          {!full && <Button tone="dark" className="flex-1" onClick={() => void roomAsk.fill()}>{t('fillBots')}</Button>}
          <Button className="flex-[1.4]" disabled={!full || status !== 'on'} onClick={() => void roomAsk.start()}>{t(full ? 'startMatch' : 'waitingSeats')}</Button>
        </div>
      ) : <p role="status" className="py-3 text-center text-mist">{t('waitingHost')}</p>}>
      <p dir="ltr" className="gold-text text-center text-[56px] font-bold leading-none tracking-[.12em]" data-testid="room-code">{room.code}</p>
      <div className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-2.5">
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#1f7a4d] px-3 text-center text-[15px] font-medium leading-tight text-white">
          <Icon name="chat" size={20} />{t('shareWhatsApp')}
        </a>
        <Button tone="dark" icon="copy" onClick={() => void copy()}>{t('copyLink')}</Button>
      </div>

      <div dir="ltr" className="felt relative mx-auto mt-6 aspect-square w-full max-w-md rounded-[36px] ring-1 ring-gold/40">
        <svg viewBox="-100 -100 200 200" className="absolute inset-[24%]" fill="none" stroke="#f2d998" strokeOpacity=".3" aria-hidden><path d={star(0, 0, 96)} /><path d={star(0, 0, 86)} strokeOpacity=".15" /></svg>
        {([0, 1, 2, 3] as const).map((place) => {
          const seat = ((room.you + place) % 4) as Seat;
          const s = room.seats[seat];
          const spot = ['bottom-3 left-1/2 -translate-x-1/2', 'right-2 top-1/2 -translate-y-1/2', 'top-3 left-1/2 -translate-x-1/2', 'left-2 top-1/2 -translate-y-1/2'][place];
          const canTap = place !== 0 && !over && (isHost || s.name === null || !!s.bot);
          return (
            <button key={place} type="button" disabled={!canTap} onClick={() => tap(seat)} data-lobby-seat={place} className={`absolute w-[31%] rounded-2xl p-2 text-center transition active:scale-95 disabled:cursor-default ${spot}`}>
              {s.name === null ? (
                <span className="mx-auto grid aspect-square w-[72%] place-items-center rounded-full border-2 border-dashed border-gold/50 text-gold-light"><Icon name="plus" size={28} /></span>
              ) : (
                <Avatar id={s.avatar} className={`mx-auto w-[72%] rounded-full ring-2 ${place % 2 ? 'ring-garnet' : 'ring-gold-light'} ${s.connected ? '' : 'opacity-40'}`} />
              )}
              <span dir="auto" className="mt-1.5 block truncate text-[15px] font-medium">{s.name === null ? t('emptySeat') : nameOf(s)}</span>
              <span className="block text-[13px] leading-tight text-ivory/70">{!s.connected && s.name !== null ? t('offline') : place === 0 ? t(s.host ? 'host' : 'you') : t(s.host ? 'host' : place === 2 ? 'partner' : s.name === null ? (isHost ? 'addBot' : 'sitHere') : 'opponent')}</span>
            </button>
          );
        })}
      </div>

      <button type="button" onClick={() => setRules(true)} className="mx-auto mt-5 flex min-h-12 items-center gap-2 px-4 text-gold-light"><Icon name="gear" size={20} />{t('roomSettings')}</button>

      <Sheet open={chosen !== null} onClose={() => setPicked(null)} title={chosen?.name ? nameOf(chosen) ?? '' : t('emptySeat')}>
        {chosen && picked !== null && (
          <div className="grid gap-2.5">
            {(chosen.name === null || chosen.bot) && <Button onClick={() => pick(roomAsk.sit(picked))}>{t('sitHere')}</Button>}
            {chosen.name === null && (['easy', 'medium', 'hard'] as const).map((l) => <Button key={l} tone="dark" onClick={() => pick(roomAsk.bot(picked, l))}>{t('addBot')}: {t(l)}</Button>)}
            {chosen.name !== null && (picked + 2) % 4 !== room.you && <Button tone={chosen.bot ? 'dark' : 'gold'} onClick={() => pick(roomAsk.partner(picked))}>{t('makePartner')}</Button>}
            {chosen.bot && <Button tone="dark" onClick={() => pick(roomAsk.bot(picked, null))}>{t('removeBot')}</Button>}
            {chosen.name !== null && !chosen.bot && <Button tone="danger" onClick={() => pick(roomAsk.kick(picked))}>{t('removePlayer')}</Button>}
          </div>
        )}
      </Sheet>
      <Sheet open={rules} onClose={() => setRules(false)} title={t('roomSettings')}>
        <RoomRules value={room.settings} disabled={!isHost} onChange={(s) => { saveSettings({ roomSettings: s }); void roomAsk.settings(s); }} />
        <Button className="mt-6 w-full" onClick={() => setRules(false)}>{t('close')}</Button>
      </Sheet>
    </Page>
  );
}
