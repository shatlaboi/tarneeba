/**
 * A card is an integer 0–51: `suit * 13 + (rank - 2)`.
 * Suits are numbered in the Egyptian auction order, lowest to highest:
 * clubs, spades, hearts, diamonds.
 */
export type Card = number;
export type Suit = 0 | 1 | 2 | 3;
export type Rng = () => number;

export const CLUBS: Suit = 0;
export const SPADES: Suit = 1;
export const HEARTS: Suit = 2;
export const DIAMONDS: Suit = 3;
export const SUITS: readonly Suit[] = [0, 1, 2, 3];

export const SUIT_SYMBOL = ['♣', '♠', '♥', '♦'] as const;
const RANK_LABEL = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export const makeCard = (suit: Suit, rank: number): Card => suit * 13 + rank - 2;
export const suitOf = (card: Card): Suit => Math.floor(card / 13) as Suit;
/** 2–14, where 14 is the ace. */
export const rankOf = (card: Card): number => (card % 13) + 2;
export const rankLabel = (card: Card): string => RANK_LABEL[card % 13];
export const cardName = (card: Card): string => rankLabel(card) + SUIT_SYMBOL[suitOf(card)];

/** Parses "A♠", "10h", "Kd". Used by tests and logs. */
export function parseCard(text: string): Card {
  const suitChar = text.slice(-1).toLowerCase();
  const suit = Math.max('cshd'.indexOf(suitChar), (SUIT_SYMBOL as readonly string[]).indexOf(suitChar));
  const rank = RANK_LABEL.indexOf(text.slice(0, -1).toUpperCase());
  if (suit < 0 || rank < 0) throw new Error(`Not a card: ${text}`);
  return suit * 13 + rank;
}
export const parseCards = (text: string): Card[] => text.trim().split(/\s+/).map(parseCard);

/** Cryptographically strong when the platform offers it, so shuffles cannot be predicted. */
export const secureRng: Rng = () => {
  const c = (globalThis as { crypto?: { getRandomValues?(a: Uint32Array): Uint32Array } }).crypto;
  if (!c?.getRandomValues) return Math.random();
  return c.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
};

/** Small repeatable generator for tests and simulations. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const newDeck = (): Card[] => Array.from({ length: 52 }, (_, i) => i);

/** Four hands of 13. */
export function dealHands(rng: Rng): Card[][] {
  const deck = shuffle(newDeck(), rng);
  return [0, 1, 2, 3].map((s) => deck.slice(s * 13, s * 13 + 13));
}

/** Display order: black and red suits alternate so neighbours never blur together. */
const DISPLAY_ORDER: readonly number[] = [2, 0, 1, 3]; // ♠ ♥ ♣ ♦
export function sortHand(hand: readonly Card[]): Card[] {
  return hand
    .slice()
    .sort((a, b) => DISPLAY_ORDER[suitOf(a)] - DISPLAY_ORDER[suitOf(b)] || rankOf(b) - rankOf(a));
}
