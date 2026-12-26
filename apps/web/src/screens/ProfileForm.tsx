import { useState } from 'react';
import { AVATAR_COUNT, NICKNAME_MAX } from '@tarneeba/protocol';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/ui';
import { useT } from '../lib/i18n';
import { sfx } from '../lib/sound';
import { syncProfile } from '../state/online';
import { useSettings } from '../state/settings';

/** Nickname and avatar: all a guest needs. Shown on first launch and in the profile. */
export function ProfileForm({ welcome, onDone }: { welcome?: boolean; onDone?: () => void }) {
  const { t, dir, lang } = useT();
  const { profile, set } = useSettings();
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [avatar, setAvatar] = useState(profile?.avatar ?? 0);
  const name = nickname.trim();
  const form = (
    <form onSubmit={(e) => {
      e.preventDefault();
      if (!name) return;
      set({ profile: { nickname: name, avatar } });
      syncProfile();
      onDone?.();
    }}>
      <div role="radiogroup" aria-label={t('avatar')} className="grid grid-cols-6 gap-2">
        {Array.from({ length: AVATAR_COUNT }, (_, i) => (
          <button key={i} type="button" role="radio" aria-checked={avatar === i} aria-label={`${t('avatar')} ${i + 1}`} onClick={() => { setAvatar(i); sfx.pop(); }}
            className={`rounded-full p-0.5 transition ${avatar === i ? 'scale-110 ring-[3px] ring-gold-light' : 'opacity-75'}`}>
            <Avatar id={i} />
          </button>
        ))}
      </div>
      <label className="mt-6 block">
        <span className="mb-1.5 block text-sm text-mist">{t('nickname')}</span>
        <input id="nickname" dir="auto" value={nickname} maxLength={NICKNAME_MAX} onChange={(e) => setNickname(e.target.value)} placeholder={t('nicknameHint')} autoComplete="nickname" enterKeyHint="done"
          className="h-13 w-full rounded-xl bg-black/40 px-4 text-lg ring-1 ring-gold/40 outline-none placeholder:text-mist/60 focus:ring-2 focus:ring-gold-light" />
      </label>
      <Button type="submit" disabled={!name} className="mt-5 w-full text-[17px]">{t(welcome ? 'sitDown' : 'save')}</Button>
    </form>
  );
  if (!welcome) return form;
  return (
    <div dir={dir} className="felt flex h-full flex-col items-center overflow-y-auto px-5 py-8">
      <div className="my-auto w-full max-w-md">
        <h1 className="gold-text text-center font-display text-7xl leading-[1.4]">{t('appName')}</h1>
        <div className="mt-3 rounded-3xl bg-coal/92 p-5 ring-1 ring-gold/25">
          <h2 className="mb-5 text-center text-lg font-medium">{t('welcome')}</h2>
          {form}
        </div>
        <button type="button" onClick={() => set({ lang: lang === 'ar' ? 'en' : 'ar' })} className="mx-auto mt-3 block min-h-12 px-6 text-gold-light">{lang === 'ar' ? 'English' : 'عربي'}</button>
      </div>
    </div>
  );
}
