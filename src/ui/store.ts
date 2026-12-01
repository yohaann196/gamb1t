import { create } from 'zustand';
import type { BattleInfo, GameState } from '../core/types';
import { loadSettings, storeSettings, type Settings } from '../core/save';
import type { CutsceneScript } from '../cutscene/types';

export type Screen = 'title' | 'newgame' | 'world' | 'battle' | 'puzzle' | 'ending';

export type Modal =
  | { kind: 'prebattle'; battle: BattleInfo }
  | { kind: 'region'; regionId: number }
  | { kind: 'army'; armyId: string }
  | { kind: 'diplomacy' }
  | { kind: 'codex'; tab?: 'legends' | 'relics' | 'rules' | 'moments' }
  | { kind: 'settings' }
  | { kind: 'poi'; poiId: string }
  | { kind: 'event'; eventId: string; data: Record<string, string | number> }
  | { kind: 'drill'; armyId: string }
  | { kind: 'saves' }
  | { kind: 'help' }
  | { kind: 'turnSummary'; lines: string[] };

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'good' | 'bad' | 'relic';
}

interface UIState {
  screen: Screen;
  game: GameState | null;
  /** bumped whenever the (mutable) game state changes */
  rev: number;
  selectedArmy: string | null;
  selectedTile: number | null;
  hoverTile: number | null;
  modal: Modal | null;
  modalStack: Modal[];
  toasts: Toast[];
  settings: Settings;
  cutscene: CutsceneScript | null;
  walk: { active: boolean; steps: number; nearPoi: string | null };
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
  game: null,
  rev: 0,
  selectedArmy: null,
  selectedTile: null,
  hoverTile: null,
  modal: null,
  modalStack: [],
  toasts: [],
  settings: loadSettings(),
  cutscene: null,
  walk: { active: false, steps: 0, nearPoi: null },
  busy: null,
  set: (p) => set(p),
  bump: () => set({ rev: get().rev + 1 }),
  openModal: (m) => {
    const cur = get().modal;
    set({ modal: m, modalStack: cur ? [...get().modalStack, cur] : get().modalStack });
  },
  closeModal: () => {
    const stack = [...get().modalStack];
    const prev = stack.pop() ?? null;
    set({ modal: prev, modalStack: stack });
  },
  toast: (text, kind = 'info') => {
    const t = { id: toastId++, text, kind };
    set({ toasts: [...get().toasts, t].slice(-5) });
    setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== t.id) }), 4200);
  },
  updateSettings: (p) => {
    const s = { ...get().settings, ...p };
    storeSettings(s);
    set({ settings: s });
  },
}));

export const ui = () => useUI.getState();
