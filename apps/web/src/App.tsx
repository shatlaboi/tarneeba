import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useT } from './lib/i18n';
import { useNav, useToasts, type Screen } from './state/nav';
import { joinRoom, returnToTable } from './state/online';
import { useSettings } from './state/settings';
import { BotSetup } from './screens/BotSetup';
import { Friends } from './screens/Friends';
import { Home } from './screens/Home';
import { HowTo } from './screens/HowTo';
import { Lobby } from './screens/Lobby';
import { Profile } from './screens/Profile';
import { Queue } from './screens/Queue';
import { SettingsScreen } from './screens/Settings';
import { ProfileForm } from './screens/ProfileForm';
import { TableScreen } from './table/TableScreen';

const SCREENS: Record<Screen, () => React.ReactNode> = {
  home: Home, bots: BotSetup, friends: Friends, queue: Queue, lobby: Lobby, table: TableScreen, profile: Profile, howto: HowTo, settings: SettingsScreen,
};

/** An invitation link carries the room code. It is read once and then removed from the address bar. */
function takeInvite(): string | null {
  if (!__ONLINE__) return null;
  const code = new URLSearchParams(location.search).get('room');
  if (code) history.replaceState(null, '', location.pathname);
  return code && /^\d{6}$/.test(code) ? code : null;
}
const invite = takeInvite();

export function App() {
  const screen = useNav((s) => s.screen);
  const { lang, dir } = useT();
  const profile = useSettings((s) => s.profile);
  const [invited, setInvited] = useState(invite);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);
  useEffect(() => {
    if (!invite) returnToTable();
  }, []);
  useEffect(() => {
    if (!profile || !invited) return;
    setInvited(null);
    void joinRoom(invited);
  }, [profile, invited]);

  if (!profile) return <><ProfileForm welcome /><Toasts /></>;
  const Current = SCREENS[screen];
  return (
    <>
      <motion.div key={screen} className="h-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
        <Current />
      </motion.div>
      <Toasts />
    </>
  );
}

function Toasts() {
  const items = useToasts((s) => s.items);
  const { dir } = useT();
  return (
    <div dir={dir} role="status" className="pointer-events-none fixed inset-x-0 top-[max(124px,calc(env(safe-area-inset-top)+120px))] z-[320] flex flex-col items-center gap-2 px-6">
      <AnimatePresence>
        {items.map((i) => (
          <motion.p key={i.id} layout initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl bg-ivory px-4 py-2.5 text-center text-[15px] font-medium text-[#21180a] shadow-xl">
            {i.text}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  );
}
