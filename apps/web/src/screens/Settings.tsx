import { useEffect, useState } from 'react';
import { Button, Choice, Page, Toggle } from '../components/ui';
import { useT } from '../lib/i18n';
import { go } from '../state/nav';
import { useSettings } from '../state/settings';

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}
let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e as InstallEvent;
  listeners.forEach((f) => f());
});

export function SettingsScreen() {
  const { t } = useT();
  const s = useSettings();
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  return (
    <Page title={t('settings')} onBack={() => go('home')}>
      <Choice label={t('language')} value={s.lang} onChange={(lang) => s.set({ lang })} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
      <div className="mt-5 divide-y divide-white/10">
        <Toggle label={t('sound')} value={s.sound} onChange={(sound) => s.set({ sound })} />
        <Toggle label={t('vibration')} value={s.vibration} onChange={(vibration) => s.set({ vibration })} />
        <Toggle label={t('fastGame')} hint={t('fastGameHint')} value={s.fast} onChange={(fast) => s.set({ fast })} />
        <Toggle label={t('twoTap')} hint={t('twoTapHint')} value={s.twoTap} onChange={(twoTap) => s.set({ twoTap })} />
        <Toggle label={t('fourColour')} hint={t('fourColourHint')} value={s.fourColour} onChange={(fourColour) => s.set({ fourColour })} />
        <Toggle label={t('muteReactions')} value={s.muted} onChange={(muted) => s.set({ muted })} />
      </div>
      {installEvent && (
        <div className="mt-6 rounded-2xl bg-felt/50 p-5">
          <p className="mb-3 text-[15px]">{t('installHint')}</p>
          <Button icon="down" className="w-full" onClick={() => { void installEvent?.prompt(); installEvent = null; redraw((n) => n + 1); }}>{t('install')}</Button>
        </div>
      )}
    </Page>
  );
}
