import { motion } from 'framer-motion';
import { useState } from 'react';
import { parseCards } from '@tarneeba/engine';
import { Avatar } from '../components/Avatar';
import { CardFace, star } from '../components/Card';
import { Icon, type IconName } from '../components/Icon';
import { useT } from '../lib/i18n';
import { sfx } from '../lib/sound';
import { resumeLocal, savedMatch } from '../state/local';
import { go } from '../state/nav';
import { joinQueue } from '../state/online';
import { useSettings } from '../state/settings';

const HERO = parseCards('Js Qh Ks Ad As');

export function Home() {
  const { t, dir, lang } = useT();
  const profile = useSettings((s) => s.profile)!;
  const set = useSettings((s) => s.set);
  const [saved] = useState(savedMatch);

  return (
    <div dir={dir} className="felt h-full overflow-y-auto">
      <div className="mx-auto grid min-h-full max-w-5xl grid-rows-[auto_minmax(230px,1fr)_auto] landscape:grid-cols-2 landscape:grid-rows-[auto_1fr] landscape:gap-x-6">
        <header className="safe-x flex items-center justify-between pt-[max(12px,env(safe-area-inset-top))] landscape:col-span-2">
          <button type="button" onClick={() => go('profile')} className="flex min-h-12 items-center gap-2.5 rounded-full bg-coal/55 pe-4 transition active:scale-95" aria-label={t('profile')}>
            <Avatar id={profile.avatar} className="size-12" />
            <span dir="auto" className="max-w-36 truncate text-[15px] font-medium">{profile.nickname}</span>
          </button>
          <button type="button" onClick={() => set({ lang: lang === 'ar' ? 'en' : 'ar' })} lang={lang === 'ar' ? 'en' : 'ar'} className="min-h-12 rounded-full bg-coal/55 px-5 text-[15px] transition active:scale-95">
            {lang === 'ar' ? 'English' : 'عربي'}
          </button>
        </header>

        <Hero />

        <nav className="safe-x self-end rounded-t-[28px] bg-coal/92 pt-5 pb-[max(20px,env(safe-area-inset-bottom))] ring-1 ring-gold/25 landscape:self-center landscape:rounded-[28px] landscape:pb-5 landscape:me-4 landscape:mb-4">
          {saved && (
            <Row icon="play" title={t('continueMatch')} sub={t('continueSub', { us: saved.state.scores[0], them: saved.state.scores[1], hand: saved.state.handNo })} onClick={resumeLocal} gold />
          )}
          {__ONLINE__ && <Row icon="globe" title={t('playOnline')} sub={t('playOnlineSub')} onClick={() => void joinQueue()} gold={!saved} />}
          <Row icon="chip" title={t('playBots')} sub={t('playBotsSub')} onClick={() => go('bots')} gold={!saved && !__ONLINE__} />
          {__ONLINE__ && (
            <>
              <Row icon="friends" title={t('playFriends')} sub={t('playFriendsSub')} onClick={() => go('friends')} />
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Small icon="plus" label={t('createRoom')} onClick={() => go('friends')} />
                <Small icon="key" label={t('joinRoom')} onClick={() => { go('friends'); requestAnimationFrame(() => document.getElementById('room-code')?.focus()); }} />
              </div>
            </>
          )}
          <div className="mt-3 grid grid-cols-3 border-t border-white/10 pt-2">
            <Tab icon="chart" label={t('profile')} onClick={() => go('profile')} />
            <Tab icon="book" label={t('howTo')} onClick={() => go('howto')} />
            <Tab icon="gear" label={t('settings')} onClick={() => go('settings')} />
          </div>
          {!__ONLINE__ && <p className="mt-2 text-center text-[13px] text-mist">{t('offlineBuild')}</p>}
        </nav>
      </div>
    </div>
  );
}

/** A winning hand under the lamp, with the name set in Ruqaa lettering. */
function Hero() {
  const { t, lang } = useT();
  return (
    <div className="relative flex min-h-0 flex-col items-center justify-center overflow-hidden py-3" >
      <svg viewBox="-100 -100 200 200" className="absolute h-[118%] max-h-[560px] opacity-60" fill="none" stroke="#f2d998" aria-hidden>
        <path d={star(0, 0, 97)} strokeOpacity=".3" strokeWidth=".6" /><path d={star(0, 0, 90)} strokeOpacity=".18" strokeWidth=".5" /><circle r="62" strokeOpacity=".16" strokeWidth=".5" />
      </svg>
      <div dir="ltr" className="relative h-[clamp(118px,23vh,220px)] w-full" aria-hidden>
        {HERO.map((c, i) => (
          <motion.div key={c} className="absolute bottom-0 left-1/2 aspect-[100/142] h-full origin-[50%_130%] drop-shadow-[0_8px_14px_rgb(0_0_0/.45)]" initial={{ x: '-50%', rotate: 0, y: 40 }} animate={{ x: '-50%', rotate: (i - 2) * 15, y: 0 }} transition={{ type: 'spring', stiffness: 120, damping: 15, delay: 0.1 }}>
            <CardFace card={c} />
          </motion.div>
        ))}
      </div>
      <h1 className="relative mt-3 text-center font-display" lang={lang}>
        <span className={`gold-text block px-6 leading-[1.5] drop-shadow-[0_3px_0_rgb(0_0_0/.45)] ${lang === 'ar' ? 'text-[clamp(60px,18vw,96px)] landscape:text-[clamp(52px,9vw,110px)]' : 'text-[clamp(52px,15vw,84px)] landscape:text-[clamp(46px,7.5vw,92px)]'}`}>{t('appName')}</span>
      </h1>
      <p className="relative mt-1 text-[15px] text-ivory/80">{t('tagline')}</p>
    </div>
  );
}

function Row({ icon, title, sub, onClick, gold }: { icon: IconName; title: string; sub: string; onClick: () => void; gold?: boolean }) {
  return (
    <button type="button" onClick={() => { sfx.pop(); onClick(); }} className={`mt-2 flex min-h-16 w-full items-center gap-4 rounded-2xl px-4 text-start transition first:mt-0 active:scale-[.98] ${gold ? 'gold-face' : 'bg-white/6 ring-1 ring-white/8'}`}>
      <Icon name={icon} size={26} className={gold ? '' : 'text-gold-light'} />
      <span>
        <span className="block text-[17px] font-semibold leading-snug">{title}</span>
        <span className={`block text-[13px] ${gold ? 'opacity-75' : 'text-mist'}`}>{sub}</span>
      </span>
    </button>
  );
}
const Small = ({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) => (
  <button type="button" onClick={() => { sfx.pop(); onClick(); }} className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-start text-[14px] leading-tight ring-1 ring-gold/30 transition active:scale-[.97]">
    <Icon name={icon} size={18} className="text-gold-light" />{label}
  </button>
);
const Tab = ({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) => (
  <button type="button" onClick={() => { sfx.pop(); onClick(); }} className="flex min-h-14 flex-col items-center justify-start gap-1 rounded-xl px-1 py-1.5 text-center text-[13px] leading-tight text-ivory/85 transition active:scale-95">
    <Icon name={icon} className="text-gold-light" />{label}
  </button>
);
