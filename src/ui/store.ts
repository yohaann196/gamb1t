import { create } from 'zustand';
import type { BattleInfo } from '../core/types';
import { loadSettings, storeSettings, type Settings } from '../core/save';
import type { CutsceneScript } from '../cutscene/types';
import type { AdventureState } from '../adventure/state';

export type Screen = 'title' | 'newgame' | 'world' | 'battle' | 'puzzle' | 'race' | 'checkers' | 'dungeon' | 'ending';

export type Modal =
  | { kind: 'prefight'; battle: BattleInfo }
  | { kind: 'shrine'; shrineId: string }
  | { kind: 'merchant' }
  | { kind: 'peddler'; id: string }
  | { kind: 'lore'; title: string; text: string }
  | { kind: 'reward'; title: string; lines: string[]; color?: string }
  | { kind: 'choice'; bossId: string }
  | { kind: 'menu'; tab?: 'quests' | 'map' | 'powers' | 'collection' | 'settings' }
  | { kind: 'drill' }
  | { kind: 'saves' }
  | { kind: 'settings' }
  | { kind: 'codex' }
  | { kind: 'trophies' }
  | { kind: 'part1' }
  | { kind: 'defeat' };

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'relic';
}

export interface TitleCard {
  kanji: string;
  chapter: string;
  name: string;
  blurb: string;
  color: string;
}

interface UIState {
  screen: Screen;
  adv: AdventureState | null;
  rev: number;
  modal: Modal | null;
  modalStack: Modal[];
  toasts: Toast[];
  settings: Settings;
  cutscene: CutsceneScript | null;
  prompt: string | null;
  titleCard: TitleCard | null;
  regionName: string;
  busy: string | null;
  /** stream chat lines currently on screen */
  chat: { id: number; text: string }[];
  /** something on screen that should pause battle clocks (rules intro) */
  holdClock: boolean;
  /** a companion line (Witty Alien / Passant) */
  quip: { who: 'alien' | 'passant'; text: string; id: number } | null;
  pushChat: (lines: string[]) => void;
  sayQuip: (who: 'alien' | 'passant', text: string) => void;
  set: (p: Partial<UIState>) => void;
  bump: () => void;
  openModal: (m: Modal) => void;
  closeModal: () => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  updateSettings: (p: Partial<Settings>) => void;
}

let toastId = 1;
let chatId = 1;

export const useUI = create<UIState>((set, get) => ({
  screen: 'title',
  adv: null,
  rev: 0,
  modal: null,
  modalStack: [],
  toasts: [],
  settings: loadSettings(),
  cutscene: null,
  prompt: null,
  titleCard: null,
  regionName: '',
  busy: null,
  chat: [],
  quip: null,
  holdClock: false,
  pushChat: (lines) => {
    // stream the burst in one line at a time, then let it scroll away
    lines.forEach((text, i) =>
      setTimeout(() => {
        const m = { id: chatId++, text };
        set({ chat: [...get().chat, m].slice(-8) });
        setTimeout(() => set({ chat: get().chat.filter((x) => x.id !== m.id) }), 6500);
      }, i * 380),
    );
  },
  sayQuip: (who, text) => {
    const q = { who, text, id: chatId++ };
    set({ quip: q });
    setTimeout(() => get().quip?.id === q.id && set({ quip: null }), 5200);
  },
  set: (p) => set(p),
  bump: () => set({ rev: get().rev + 1 }),
  openModal: (m) => {
    const cur = get().modal;
    if (document.pointerLockElement) document.exitPointerLock();
    set({ modal: m, modalStack: cur ? [...get().modalStack, cur] : get().modalStack });
  },
  closeModal: () => {
    const stack = [...get().modalStack];
    const prev = stack.pop() ?? null;
    set({ modal: prev, modalStack: stack });
  },
  toast: (text, kind = 'info') => {
    const t = { id: toastId++, text, kind };
    set({ toasts: [...get().toasts, t].slice(-4) });
    setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== t.id) }), 3800);
  },
  updateSettings: (p) => {
    const s = { ...get().settings, ...p };
    storeSettings(s);
    set({ settings: s });
  },
}));

export const ui = () => useUI.getState();
