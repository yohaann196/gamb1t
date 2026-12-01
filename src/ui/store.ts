import { create } from 'zustand';
import type { BattleInfo } from '../core/types';
import { loadSettings, storeSettings, type Settings } from '../core/save';
import type { CutsceneScript } from '../cutscene/types';
import type { AdventureState } from '../adventure/state';

export type Screen = 'title' | 'newgame' | 'world' | 'battle' | 'puzzle' | 'dungeon' | 'ending';

export type Modal =
  | { kind: 'prefight'; battle: BattleInfo }
  | { kind: 'shrine'; shrineId: string }
  | { kind: 'merchant' }
  | { kind: 'lore'; title: string; text: string }
  | { kind: 'reward'; title: string; lines: string[]; color?: string }
  | { kind: 'choice'; bossId: string }
  | { kind: 'menu'; tab?: 'map' | 'retinue' | 'techniques' | 'relics' | 'moments' | 'codex' | 'settings' }
  | { kind: 'drill' }
  | { kind: 'saves' }
  | { kind: 'settings' }
  | { kind: 'codex' }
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
  set: (p: Partial<UIState>) => void;
  bump: () => void;
  openModal: (m: Modal) => void;
  closeModal: () => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  updateSettings: (p: Partial<Settings>) => void;
}

let toastId = 1;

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
