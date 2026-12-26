import { CARD_RATIO } from '../components/Card';

export interface Spot {
  x: number;
  y: number;
  rotate: number;
  scale: number;
}
/** Seats from this player's chair: 0 me, 1 right, 2 partner, 3 left. */
export type Place = 0 | 1 | 2 | 3;

export interface TableLayout {
  wide: boolean;
  cardW: number;
  cardH: number;
  avatar: number;
  center: { x: number; y: number };
  seats: { x: number; y: number }[];
  /** Top edge of the resting hand. */
  handTop: number;
  /** Width kept clear for the hand. */
  fan: (count: number, index: number) => Spot;
  trick: (place: Place) => Spot;
}

const clamp = (min: number, v: number, max: number) => Math.min(max, Math.max(min, v));

/** `panelH` is the height of the bidding panel for this rule set. Works out every position from the table's size, so any screen shape gets a proper table. */
export function layoutTable(w: number, h: number, bottomInset = 0, panelH = 165): TableLayout {
  const wide = w > h * 1.05;
  const cardW = wide ? clamp(52, h * 0.165, 112) : clamp(56, Math.min(w * 0.178, h * 0.11), 100);
  const cardH = cardW * CARD_RATIO;
  const avatar = wide ? clamp(46, h * 0.115, 76) : clamp(50, w * 0.15, 76);
  const handTop = h - bottomInset - cardH - (wide ? 6 : 14);
  const center = { x: w / 2, y: wide ? h * 0.415 : (60 + handTop - 40) / 2 + 14 };
  const sideX = wide ? Math.max(avatar * 0.95, w / 2 - Math.max(h * 0.85, w * 0.36)) : avatar * 0.5 + 12;
  // On short phones the side players move up so the bidding panel never covers them.
  const sideY = Math.min(center.y - 6, wide ? Infinity : handTop - avatar * 1.95 - 30 - panelH);
  const seats = [
    { x: wide ? Math.max(avatar * 0.95, w / 2 - cardW * 5.6) : avatar * 0.5 + 14, y: wide ? h - bottomInset - avatar * 0.9 : handTop - avatar * 0.62 - 8 },
    { x: w - sideX, y: sideY },
    { x: w / 2, y: wide ? avatar * 0.5 + 8 : 62 + avatar * 0.5 + 6 },
    { x: sideX, y: sideY },
  ];
  const room = wide ? Math.min(w - 2 * (seats[0].x + avatar * 0.75), cardW * 9.5) : w - 14;

  const fan = (count: number, index: number): Spot => {
    const step = count > 1 ? Math.min(cardW * 0.66, (room - cardW) / (count - 1)) : 0;
    const off = index - (count - 1) / 2;
    const turn = Math.min(1.7, 20 / Math.max(count, 1));
    return { x: w / 2 + off * step - cardW / 2, y: handTop + off * off * (cardW / 260), rotate: off * turn, scale: 1 };
  };

  const trickScale = wide ? 1 : clamp(1.04, h / 660, 1.28);
  const dx = cardW * (wide ? 0.95 : 0.62 * trickScale);
  const dy = cardH * (wide ? 0.3 : 0.42 * trickScale);
  const offsets = [[0, dy, 2], [dx, 0, 7], [0, -dy, -3], [-dx, 0, -6]] as const;
  const trick = (place: Place): Spot => {
    const [ox, oy, rotate] = offsets[place];
    return { x: center.x + ox - cardW / 2, y: center.y + oy - cardH / 2, rotate, scale: trickScale };
  };
  return { wide, cardW, cardH, avatar, center, seats, handTop, fan, trick };
}
