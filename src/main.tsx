import { createRoot } from 'react-dom/client';
import './ui/style.css';
import { App } from './ui/App';
import { runtime } from './app/runtime';
import { setLabelRoot, warmEngine } from './app/flow';

const canvas = document.getElementById('gl') as HTMLCanvasElement;
runtime.init(canvas);
const labels = document.createElement('div');
document.body.appendChild(labels);
setLabelRoot(labels);
createRoot(document.getElementById('ui')!).render(<App />);
// boot the chess engine in the background
setTimeout(() => warmEngine(), 500);
// debug handle (dev & automated tests)
import('./app/flow').then((flow) =>
  import('./core/game').then((game) => import('./ui/store').then((store) => ((window as any).__gamb1t = { runtime, flow, game, store: store.useUI }))),
);
