import { useCallback, useEffect, useState } from 'react';
import type { PlayerStats } from '@tarneeba/protocol';
import { Avatar } from '../components/Avatar';
import { Button, Choice, IconButton, Page, Sheet } from '../components/ui';
import { botName, useT, type Key } from '../lib/i18n';
import { go } from '../state/nav';
import { fetchStats } from '../state/online';
import { useSettings } from '../state/settings';
import { ProfileForm } from './ProfileForm';

export function Profile() {
  const { t, lang } = useT();
  const { profile, botStats } = useSettings();
  const [tab, setTab] = useState<'bots' | 'online'>('bots');
  const [online, setOnline] = useState<PlayerStats | 'loading' | 'failed'>('loading');
  const [edit, setEdit] = useState(false);
  const loadOnline = useCallback(async () => {
    setOnline('loading');
    setOnline((await fetchStats()) ?? 'failed');
  }, []);
  useEffect(() => {
    if (tab === 'online') void loadOnline();
  }, [tab, loadOnline]);
  const stats = tab === 'bots' ? botStats : typeof online === 'string' ? null : online;

  return (
    <Page title={t('profile')} onBack={() => go('home')}>
      <div className="flex items-center gap-4">
        <Avatar id={profile!.avatar} className="size-20 rounded-full ring-2 ring-gold" />
        <p dir="auto" className="min-w-0 flex-1 truncate text-start text-2xl font-semibold">{profile!.nickname}</p>
        <IconButton icon="gear" label={t('welcome')} onClick={() => setEdit(true)} />
      </div>
      {__ONLINE__ && <div className="mt-6"><Choice label={t('games')} value={tab} onChange={setTab} options={[{ value: 'bots', label: t('againstBots') }, { value: 'online', label: t('online') }]} /></div>}
      {stats ? <Numbers s={stats} /> : online === 'loading' ? <p role="status" className="py-14 text-center text-mist">{t('connecting')}</p> : (
        <div className="py-12 text-center"><p className="text-mist">{t('onlineStatsFail')}</p><Button tone="dark" className="mx-auto mt-4" onClick={() => void loadOnline()}>{t('retry')}</Button></div>
      )}
      {stats && (
        <section className="mt-8">
          <h2 className="font-display text-2xl text-gold-light">{t('history')}</h2>
          {!stats.history.length && <p className="mt-2 text-mist">{t('noHistory')}</p>}
          <ul className="mt-2 divide-y divide-white/10">
            {stats.history.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <span className={`w-16 shrink-0 rounded-md py-1 text-center text-sm font-semibold ${m.won ? 'bg-gold text-coal' : 'bg-white/10 text-mist'}`}>{t(m.won ? 'won' : 'lost')}</span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block truncate">{t('with', { name: botName(m.partner, lang) })}{lang === 'ar' ? '، ' : ', '}{t('vs', { a: botName(m.opponents[0], lang), b: botName(m.opponents[1], lang) })}</span>
                  <span className="block text-mist">{t(m.mode)}{lang === 'ar' ? '، ' : ', '}{new Date(m.endedAt).toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' })}</span>
                </span>
                <bdi dir="ltr" className="text-xl font-bold tabular-nums">{lang === 'ar' ? `${m.them} : ${m.us}` : `${m.us} : ${m.them}`}</bdi>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Sheet open={edit} onClose={() => setEdit(false)} title={t('welcome')}><ProfileForm onDone={() => setEdit(false)} /></Sheet>
    </Page>
  );
}

function Numbers({ s }: { s: PlayerStats }) {
  const { t } = useT();
  const rate = s.games ? Math.round((s.wins / s.games) * 100) : 0;
  const rows: [Key, number][] = [['games', s.games], ['bestStreak', s.bestStreak], ['bidsMade', s.bidsMade], ['bidsFailed', s.bidsFailed], ['kaboots', s.kaboots]];
  return (
    <div className="mt-6 grid gap-6 sm:grid-cols-[200px_1fr] sm:items-center">
      <div className="relative mx-auto size-44">
        <svg viewBox="0 0 100 100" className="-rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="44" fill="none" stroke="#ffffff14" strokeWidth="9" />
          {rate > 0 && <circle cx="50" cy="50" r="44" fill="none" stroke="#d2a544" strokeWidth="9" strokeDasharray={`${rate * 2.765} 276.5`} />}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center"><bdi className="text-4xl font-bold">{rate}%</bdi><span className="text-sm text-mist">{t('winRate')}</span></div>
      </div>
      <dl className="text-[15px]">
        <div className="flex gap-6 pb-3 text-lg"><div className="flex gap-2"><dt className="text-mist">{t('wins')}</dt><dd className="font-semibold">{s.wins}</dd></div><div className="flex gap-2"><dt className="text-mist">{t('losses')}</dt><dd className="font-semibold">{s.losses}</dd></div></div>
        {rows.map(([k, v]) => <div key={k} className="flex justify-between border-t border-white/10 py-2.5"><dt className="text-ivory/85">{t(k)}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
    </div>
  );
}
