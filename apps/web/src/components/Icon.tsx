const PATHS = {
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 4 6 4 9s-1 6-4 9c-3-3-4-6-4-9s1-6 4-9Z',
  friends: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.300M18 14.500c2 .8 3.200 2.600 3.500 5.500',
  chip: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
  chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  book: 'M12 6c-2-1.700-5-2-8-2v14c3 0 6 .3 8 2 2-1.700 5-2 8-2V4c-3 0-6 .3-8 2ZM12 6v14',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 2.500l1 3 2.500 1 2.800-1.400 2.100 2.100L19 10l1 2.500 1.500-.5M12 21.500l-1-3-2.500-1-2.800 1.400-2.100-2.100L5 14l-1-2.500-1.500.5M19 14l1.400 2.800-2.100 2.100L15.500 17.500M5 10 3.600 7.200l2.100-2.100L8.500 6.500',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6 6 18',
  door: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  menu: 'M4 7h16M4 12h16M4 17h16',
  chat: 'M4 5h16v11H11l-5 4v-4H4z',
  cards: 'M4 7l9-3 4 13-9 3zM15.500 6H20v13h-5',
  plus: 'M12 5v14M5 12h14',
  play: 'M7 4.500v15l12-7.500z',
  key: 'M14.500 4a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11ZM10.500 13.500 4 20v-3M7 17l2 2',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6',
  sound: 'M4 9h4l5-4v14l-5-4H4zM17 8.500c2 2 2 5 0 7M19.500 6c3.500 3.500 3.500 8.500 0 12',
  down: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  check: 'M5 12.500 10 17 19 7',
} as const;
export type IconName = keyof typeof PATHS;

/** `back` points along the reading direction, so it flips for Arabic. */
export const Icon = ({ name, size = 22, className = '' }: { name: IconName; size?: number; className?: string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${name === 'back' || name === 'door' || name === 'play' ? 'rtl:-scale-x-100' : ''} ${className}`}>
    <path d={PATHS[name]} />
  </svg>
);
