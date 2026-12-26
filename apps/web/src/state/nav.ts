import { create } from 'zustand';

export type Screen = 'home' | 'bots' | 'friends' | 'queue' | 'lobby' | 'table' | 'profile' | 'howto' | 'settings';
interface Nav {
  screen: Screen;
  go: (screen: Screen) => void;
}
export const useNav = create<Nav>()((set) => ({ screen: 'home', go: (screen) => set({ screen }) }));
export const go = (screen: Screen) => useNav.getState().go(screen);

interface Toasts {
  items: { id: number; text: string }[];
}
export const useToasts = create<Toasts>()(() => ({ items: [] }));
let nextId = 1;
export function toast(text: string, ms = 2600) {
  const id = nextId++;
  useToasts.setState((s) => ({ items: [...s.items.filter((i) => i.text !== text).slice(-1), { id, text }] }));
  setTimeout(() => useToasts.setState((s) => ({ items: s.items.filter((i) => i.id !== id) })), ms);
}
