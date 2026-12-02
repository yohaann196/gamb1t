import { musicLog } from './audio/audio';
import { createRoot } from 'react-dom/client';
import { preloadCharacters } from './render/character';
import './ui/style.css';
import { App } from './ui/App';
import { runtime } from './app/runtime';
import { warmEngine } from './app/flow';
import * as flow from './app/flow';
import * as world from './adventure/world';
import { useUI } from './ui/store';
import { saveGame } from './core/save';

const canvas = document.getElementById('gl') as HTMLCanvasElement;
runtime.init(canvas);
// start fetching the character models immediately
preloadCharacters();
createRoot(document.getElementById('ui')!).render(<App />);
// autosave when the tab closes (outside battles/puzzles, whose results are applied on completion)
window.addEventListener('beforeunload', () => {
  const st = useUI.getState();
  if (st.adv && st.screen === 'world') saveGame(st.adv, 'auto');
});
// boot the chess engine in the background
setTimeout(() => warmEngine(), 500);
// debug handle (dev & automated tests)
(window as any).__gamb1t = { runtime, flow, world, store: useUI, audio: { musicLog } };
