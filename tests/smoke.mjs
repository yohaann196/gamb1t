// Browser smoke test: boots the game, starts a campaign, fights a battle,
// solves a puzzle, plays a cutscene and ends turns. Fails on any page error.
// Usage: npm run dev (in another terminal), then `npm run smoke` [url]
import { createRequire } from 'node:module';

// Resolve Playwright from the project or a global install (NODE_PATH).
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const url = process.argv[2] ?? 'http://localhost:5173/';
const errors = [];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/Outdated Optimize Dep/.test(m.text()) && errors.push(m.text()));
const step = async (name, fn) => {
  process.stdout.write(`• ${name}... `);
  await fn();
  console.log('ok');
};
const skipCutscenes = async () => {
  for (let i = 0; i < 6; i++) {
    const s = await page.$('text=Skip');
    if (!s) break;
    await s.click();
    await page.waitForTimeout(300);
  }
};

await step('boot', async () => {
  await page.goto(url);
  await page.waitForFunction(() => window.__gamb1t, null, { timeout: 30000 });
  await page.evaluate(() => window.__gamb1t.store.getState().updateSettings({ cutscenes: 'short' }));
});
await step('new campaign', async () => {
  await page.click('text=New Campaign');
  await page.click('text=Begin the Campaign');
  await page.waitForTimeout(1500);
  await skipCutscenes();
  await page.evaluate(() => window.__gamb1t.store.getState().set({ modal: null, modalStack: [] }));
});
await step('battle', async () => {
  await page.evaluate(() => {
    const g = window.__gamb1t;
    const s = g.store.getState().game;
    const a = s.armies.find((x) => x.faction === s.playerId);
    const target = s.regions.find((r) => !r.owner);
    g.flow.fightBattle(g.game.prepareBattle(s, a, target.center));
  });
  await page.waitForTimeout(2500);
  await skipCutscenes();
  for (let k = 0; k < 3; k++) {
    await page.evaluate(async () => {
      const s = window.__gamb1t.flow.battle.session;
      for (let i = 0; i < 100 && s.status !== 'player' && s.status !== 'over'; i++) await new Promise((r) => setTimeout(r, 100));
      if (s.status !== 'player') return;
      const moves = s.chess.moves({ verbose: true });
      const m = moves[0];
      await s.playerMove(m.from, m.to, m.promotion);
    });
  }
  await page.evaluate(() => window.__gamb1t.flow.battle.session.finish({ result: 'win', reason: 'Checkmate' }));
  await page.waitForTimeout(2500);
  await skipCutscenes();
  await page.click('text=Return to the realm', { timeout: 15000 });
  await page.waitForTimeout(1000);
  await skipCutscenes();
});
await step('puzzle', async () => {
  await page.evaluate(() => window.__gamb1t.flow.openPuzzle({ target: 1000, title: 'Smoke', subtitle: '', onDone() {} }));
  await page.waitForTimeout(2500);
  const st = await page.evaluate(async () => {
    const s = window.__gamb1t.flow.puzzle.session;
    for (let i = 0; i < 60 && s.status !== 'player'; i++) await new Promise((r) => setTimeout(r, 100));
    while (s.status === 'player') {
      const u = s.puzzle.moves[s.idx];
      await s.move(u.slice(0, 2), u.slice(2, 4), u[4]);
    }
    return s.status;
  });
  if (st !== 'solved') throw new Error(`puzzle status ${st}`);
  await page.click('text=Continue');
});
await step('end turns', async () => {
  for (let i = 0; i < 3; i++) {
    await page.evaluate(async () => {
      const g = window.__gamb1t;
      g.store.getState().set({ modal: null, modalStack: [] });
      await g.flow.endTurn();
    });
    await page.waitForTimeout(800);
  }
});
await browser.close();
if (errors.length) {
  console.error('Page errors:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('Smoke test passed.');
