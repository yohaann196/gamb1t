import { createRoot } from 'react-dom/client';
import './ui/style.css';
import { App } from './ui/App';
import { runtime } from './app/runtime';
import { setLabelRoot, warmEngine } from './app/flow';
import * as flow from './app/flow';
import * as game from './core/game';
import { useUI } from './ui/store';
import { saveGame } from './core/save';

const canvas = document.getElementById('gl') as HTMLCanvasElement;
runtime.init(canvas);
const labels = document.createElement('div');
document.body.appendChild(labels);
setLabelRoot(labels);
createRoot(document.getElementById('ui')!).render(<App />);
// autosave when the tab closes (outside battles/puzzles, whose results are applied on completion)
window.addEventListener('beforeunload', () => {
  const st = useUI.getState();
  if (st.game && st.screen === 'world') saveGame(st.game, 'auto');
});
// boot the chess engine in the background
setTimeout(() => warmEngine(), 500);
// debug handle (dev & automated tests)
(window as any).__gamb1t = { runtime, flow, game, store: useUI };
