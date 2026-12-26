import { useState } from 'react';
import { Button, Page, Sheet } from '../components/ui';
import { useT } from '../lib/i18n';
import { go } from '../state/nav';
import { createRoom, joinRoom, useOnline } from '../state/online';
import { useSettings } from '../state/settings';
import { RoomRules } from './RoomRules';

export function Friends() {
  const { t, lang } = useT();
  const sep = lang === 'ar' ? '، ' : ', ';
  const { roomSettings, set } = useSettings();
  const connecting = useOnline((s) => s.status === 'connecting');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);
  const run = async (job: Promise<unknown>) => {
    setBusy(true);
    await job;
    setBusy(false);
  };
  // Arabic keyboards type ٠–٩.
  const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '').slice(0, 6);
  return (
    <Page title={t('playFriends')} onBack={() => go('home')}>
      <form className="rounded-2xl bg-white/5 p-5" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) void run(joinRoom(code)); }}>
        <h2 className="font-display text-2xl text-gold-light">{t('joinRoom')}</h2>
        <label className="mt-3 block">
          <span className="mb-2 block text-sm text-mist">{t('enterCode')}</span>
          <input id="room-code" dir="ltr" inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(digits(e.target.value))} placeholder="000000"
            className="h-16 w-full rounded-xl bg-black/40 text-center text-3xl font-semibold tracking-[.35em] ring-1 ring-gold/40 outline-none placeholder:text-mist/25 focus:ring-2 focus:ring-gold-light" />
        </label>
        <Button type="submit" tone="dark" className="mt-4 w-full" disabled={busy || code.length < 6}>{connecting && busy ? t('connecting') : t('join')}</Button>
      </form>
      <section className="mt-5 rounded-2xl bg-felt/50 p-5">
        <h2 className="font-display text-2xl text-gold-light">{t('createRoom')}</h2>
        <button type="button" onClick={() => setRules(true)} className="mt-2 flex min-h-12 w-full items-center justify-between gap-3 text-start text-[15px]">
          <span>{t(roomSettings.config.mode)}{sep}{t('target')} {roomSettings.config.target}{sep}{t('seconds', { n: roomSettings.turnSeconds })}</span>
          <span className="shrink-0 text-gold-light underline underline-offset-4">{t('roomSettings')}</span>
        </button>
        <Button icon="plus" className="mt-3 w-full" disabled={busy} onClick={() => void run(createRoom(roomSettings))}>{connecting && busy ? t('connecting') : t('createRoom')}</Button>
      </section>
      <Sheet open={rules} onClose={() => setRules(false)} title={t('roomSettings')}>
        <RoomRules value={roomSettings} onChange={(s) => set({ roomSettings: s })} />
        <Button className="mt-6 w-full" onClick={() => setRules(false)}>{t('save')}</Button>
      </Sheet>
    </Page>
  );
}
