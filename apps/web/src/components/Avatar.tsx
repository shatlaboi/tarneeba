import { memo } from 'react';

interface Look {
  bg: string;
  skin: string;
  hair: string;
  cloth: string;
  head: 'tarboosh' | 'turban' | 'scarf' | 'bun' | 'curls' | 'short' | 'bald' | 'cap' | 'long';
  extra?: 'moustache' | 'beard' | 'glasses' | 'shades' | 'earrings';
}

const LOOKS: Look[] = [
  { bg: '#1d6b52', skin: '#d59b6c', hair: '#241812', cloth: '#f0e6cf', head: 'short' },
  { bg: '#8e2a34', skin: '#c98d5f', hair: '#1f1511', cloth: '#d9ab48', head: 'curls', extra: 'glasses' },
  { bg: '#27567e', skin: '#e0ac80', hair: '#3a2217', cloth: '#f0e6cf', head: 'long', extra: 'earrings' },
  { bg: '#9a6b1f', skin: '#a8704a', hair: '#18110d', cloth: '#1d6b52', head: 'cap', extra: 'shades' },
  { bg: '#56306b', skin: '#d59b6c', hair: '#241812', cloth: '#e7b7a5', head: 'scarf' },
  { bg: '#22403a', skin: '#c98d5f', hair: '#1f1511', cloth: '#8e2a34', head: 'short', extra: 'moustache' },
  { bg: '#b0563c', skin: '#e0ac80', hair: '#2b1a12', cloth: '#22403a', head: 'bun', extra: 'earrings' },
  { bg: '#0f3a4a', skin: '#cf9566', hair: '#1f1511', cloth: '#f0e6cf', head: 'tarboosh', extra: 'moustache' },
  { bg: '#7a2246', skin: '#b87f54', hair: '#18110d', cloth: '#d9ab48', head: 'curls', extra: 'earrings' },
  { bg: '#4c5a2a', skin: '#b07548', hair: '#e8e2d2', cloth: '#dfe5e0', head: 'turban', extra: 'beard' },
  { bg: '#a23b57', skin: '#e0ac80', hair: '#6b6460', cloth: '#22403a', head: 'bun', extra: 'glasses' },
  { bg: '#3b3a5c', skin: '#cf9566', hair: '#d8d2c6', cloth: '#8e6a2c', head: 'bald', extra: 'moustache' },
];

/** Twelve original portraits, assembled from simple shapes. */
export const Avatar = memo(function Avatar({ id, className }: { id: number; className?: string }) {
  const { bg, skin, hair, cloth, head, extra } = LOOKS[id] ?? LOOKS[0];
  const clip = `avatar-${id}`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <clipPath id={clip}><circle cx="50" cy="50" r="50" /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="100" height="100" fill={bg} />
        <circle cx="50" cy="46" r="40" fill="#fff" opacity=".07" />
        {head === 'long' && <path d="M26 48c-2-36 50-36 48 0 1 14 3 26 6 34H20c3-8 5-20 6-34Z" fill={hair} />}
        {head === 'scarf' && <path d="M24 50c-2-40 54-40 52 0 1 18 4 30 8 40H16c4-10 7-22 8-40Z" fill={cloth} />}
        {head === 'curls' && [[28, 40, 13], [36, 26, 14], [52, 21, 15], [66, 28, 13], [73, 42, 12], [27, 53, 9], [74, 54, 9]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={hair} />)}
        {head === 'bun' && <circle cx="50" cy="13" r="12" fill={hair} />}
        <path d="M12 104c2-20 18-28 38-28s36 8 38 28Z" fill={head === 'scarf' ? '#3c2150' : cloth} />
        <path d="M42 66h16v11q-8 8-16 0Z" fill={skin} />
        <path d="M42 70q8 6 16 0v4q-8 7-16 0Z" fill="#000" opacity=".14" />
        {head !== 'scarf' && <path d="M27 50a5 6 0 1 0 5 8M73 50a5 6 0 1 1-5 8" fill={skin} />}
        <path d="M30 44c0-24 40-24 40 0v8c0 14-10 23-20 23S30 66 30 52Z" fill={skin} />
        {extra === 'beard' && <path d="M30 50c0 22 10 32 20 32s20-10 20-32c-3 9-8 10-12 10H42c-4 0-9-1-12-10Z" fill={hair} />}
        <path d="M37 45q5-4 10-1M53 44q5-3 10 1" stroke={hair === '#e8e2d2' || hair === '#d8d2c6' ? '#8f877a' : hair} strokeWidth="2.600" fill="none" strokeLinecap="round" />
        <circle cx="42" cy="51" r="2.700" fill="#20140f" /><circle cx="58" cy="51" r="2.700" fill="#20140f" />
        <path d="M50 51l-2.500 8h4" stroke="#000" strokeOpacity=".25" strokeWidth="1.800" fill="none" strokeLinecap="round" />
        <path d="M43 65q7 5 14 0" stroke={extra === 'beard' ? '#b86a55' : '#8c3f33'} strokeWidth="2.400" fill="none" strokeLinecap="round" />
        {extra === 'moustache' && <path d="M50 60c-5-1-9 0-14 5 6 1 11 1 14-2 3 3 8 3 14 2-5-5-9-6-14-5Z" fill={hair} />}
        {(head === 'short' || head === 'long' || head === 'bun') && <path d="M28 46c-3-30 47-32 44 0-3-11-9-15-15-16-8 5-20 5-24 4-3 3-4 7-5 12Z" fill={hair} />}
        {head === 'curls' && <path d="M29 42c2-16 40-18 42 0-5-8-12-9-21-9s-16 2-21 9Z" fill={hair} />}
        {head === 'bald' && <path d="M29 52c-3-6-3-10-1-14 3 2 4 7 3 14ZM71 52c3-6 3-10 1-14-3 2-4 7-3 14Z" fill={hair} />}
        {head === 'tarboosh' && (
          <g>
            <path d="M28 42 33 11q17-5 34 0l5 31q-22-9-44 0Z" fill="#a51f2c" />
            <path d="M33 11q17-5 34 0-17 5-34 0Z" fill="#7d1520" />
            <path d="M50 11q20-1 25 10v14" stroke="#1a1210" strokeWidth="2.600" fill="none" /><path d="M72 33h6l2 14h-10Z" fill="#1a1210" />
          </g>
        )}
        {head === 'turban' && (
          <g>
            <path d="M24 42c-6-24 12-34 26-34s32 10 26 34c-14-9-38-9-52 0Z" fill={cloth} />
            <path d="M26 34c14-14 32-18 48-10M31 22c12-9 26-10 38-3M50 32c10-3 18-2 26 6" stroke="#b9c2bb" strokeWidth="2" fill="none" />
          </g>
        )}
        {head === 'cap' && <path d="M28 40c-1-28 45-28 44 0 8 0 14 2 16 5-20-3-40-4-60-2Z" fill="#b2202d" />}
        {head === 'scarf' && <path d="M29 50c0-26 42-26 42 0 0 14-9 26-21 26S29 64 29 50Zm5 0c0 13 7 21 16 21s16-8 16-21c0-20-32-20-32 0Z" fill={cloth} stroke="#c48f7d" strokeWidth="1" />}
        {extra === 'glasses' && <g fill="#ffffff22" stroke="#e9d9ae" strokeWidth="2.200"><circle cx="41.500" cy="51" r="8" /><circle cx="58.500" cy="51" r="8" /><path d="M49.500 50h1" /></g>}
        {extra === 'shades' && <path d="M32 46h16v6q-2 7-8 7t-8-7ZM52 46h16v6q-2 7-8 7t-8-7ZM48 48h4" fill="#14100e" stroke="#14100e" strokeWidth="1.600" />}
        {extra === 'earrings' && <g fill="#e9bf57"><circle cx="28" cy="64" r="3.200" /><circle cx="72" cy="64" r="3.200" /></g>}
      </g>
    </svg>
  );
});
