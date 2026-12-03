// Open-world regression: title, new journey, pots, Lost Pawns, glider, lock-on, menus,
// photo mode, a guard battle and a shrine rest. Run with `npm run dev` going:
//   node tests/world-smoke.cjs   (GAMB1T_URL=http://localhost:5173/ by default)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; p.on('pageerror', (e) => errors.push('PAGE ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push('CON ' + m.text().slice(0, 160)); });
  const step = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { console.log('FAIL', name, e.message.slice(0, 120)); errors.push(name); } };
  await p.goto(process.env.GAMB1T_URL || 'http://localhost:5173/');
  await p.waitForFunction(() => window.__gamb1t, null, { timeout: 90000 });
  await p.waitForTimeout(2500);
  await step('title menu', async () => { await p.keyboard.press('Enter'); await p.waitForFunction(() => !!document.querySelector('.title-menu'), null, { timeout: 5000 }); });
  await step('trophy room', async () => { await p.click('text=Trophies'); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.evaluate(() => window.__gamb1t.store.getState().set({ modal: null })); });
  await p.evaluate(() => window.__gamb1t.store.getState().updateSettings({ cutscenes: 'off' }));
  await step('new journey', async () => { await p.click('text=New Journey'); await p.waitForTimeout(400); await p.click('text=Skip the training').catch(() => {}); await p.click('text=Begin the Journey'); await p.waitForFunction(() => window.__gamb1t.store.getState().screen === 'world' && !window.__gamb1t.store.getState().busy, null, { timeout: 120000 }); });
  await step('pot + pawn + glide + lock', async () => {
    const r = await p.evaluate(() => {
      const w = window.__gamb1t.flow.getWorldStage();
      const pot = w.pots[3]; w.teleport(pot.x - 1.6, pot.z, 0); w.facing = Math.atan2(pot.x - w.pos.x, pot.z - w.pos.z); w.strike(); for (let i = 0; i < 10; i++) w.update(1 / 30, i / 30);
      const pw = w.pawns[7]; w.teleport(pw.x, pw.z, 0); for (let i = 0; i < 5; i++) w.update(1 / 30, 1 + i / 30);
      w.pos.y += 15; w.grounded = false; w.vel.y = -1; w.onKey({ key: ' ' }, true); w.onKey({ key: ' ' }, false); for (let i = 0; i < 20; i++) w.update(1 / 30, 2 + i / 30);
      const glided = w.gliding;
      w.onKey({ key: 'f' }, true); w.onKey({ key: 'c' }, true);
      return { pot: pot.broken, pawns: window.__gamb1t.store.getState().adv.lostPawns.length, glided };
    });
    if (!r.pot || r.pawns !== 1 || !r.glided) throw new Error(JSON.stringify(r));
  });
  await step('map, codex, settings', async () => {
    for (const m of [{ kind: 'menu', tab: 'map' }, { kind: 'menu', tab: 'quests' }, { kind: 'codex' }, { kind: 'settings' }]) { await p.evaluate((m) => window.__gamb1t.store.getState().openModal(m), m); await p.waitForTimeout(400); await p.evaluate(() => window.__gamb1t.store.getState().set({ modal: null, modalStack: [] })); }
  });
  await step('photo mode', async () => { await p.keyboard.press('p'); await p.waitForTimeout(300); const on = await p.evaluate(() => ({ w: window.__gamb1t.flow.getWorldStage().photo, panel: !!document.querySelector('.photo-panel') })); if (!on.w || !on.panel) throw new Error(JSON.stringify(on)); await p.keyboard.press('3'); await p.keyboard.press('p'); });
  await step('guard battle win', async () => {
    await p.evaluate(() => { const g = window.__gamb1t; const e = g.world.getWorld().entities.find((x) => x.kind === 'guard' && x.data === 'nakamora:0'); g.flow.getWorldStage().cb.onInteract(e); });
    await p.waitForFunction(() => window.__gamb1t.store.getState().screen === 'battle' && window.__gamb1t.flow.battle?.session.status === 'player', null, { timeout: 60000 });
    await p.waitForTimeout(2500);
    await p.evaluate(() => window.__gamb1t.flow.battle.session.finish({ result: 'win', reason: 'Checkmate' }));
    await p.waitForTimeout(3000);
    await p.click('text=Continue').catch(() => {});
    await p.waitForTimeout(2500);
    await p.evaluate(() => { const s = window.__gamb1t.store.getState(); if (s.modal) s.set({ modal: null }); });
    const g = await p.evaluate(() => window.__gamb1t.store.getState().adv.guards);
    if (!g.includes('nakamora:0')) throw new Error('guard not recorded ' + JSON.stringify(g));
  });
  await step('back in world', async () => { await p.waitForFunction(() => window.__gamb1t.store.getState().screen === 'world', null, { timeout: 30000 }); });
  await step('shrine rest + travel', async () => {
    await p.evaluate(() => { const g = window.__gamb1t; const e = g.world.getWorld().entities.find((x) => x.kind === 'shrine' && x.region === 'meadow'); g.flow.getWorldStage().cb.onInteract(e); });
    await p.waitForSelector('.rest-row', { timeout: 20000 });
    await p.click('text=Night'); await p.waitForTimeout(300);
    const t = await p.evaluate(() => window.__gamb1t.flow.getWorldStage().dayT);
    if (Math.abs(t - 0.9) > 0.02) throw new Error('dayT ' + t);
  });
  
  await step('profile, story log, special event', async () => {
    await p.evaluate(() => window.__gamb1t.flow.quitToTitle());
    await p.waitForTimeout(1500);
    for (const kind of ['storylog', 'profile', 'events']) { await p.evaluate((kind) => window.__gamb1t.store.getState().openModal({ kind }), kind); await p.waitForTimeout(400); }
    const before = await p.evaluate(() => JSON.parse(localStorage.getItem('gamb1t-profile') || '{"events":[]}').events.length);
    await p.click('text=▶ Play the game');
    await p.waitForFunction(() => window.__gamb1t.flow.battle?.session.status === 'player', null, { timeout: 60000 });
    await p.evaluate(() => window.__gamb1t.flow.battle.session.finish({ result: 'draw', reason: 'Draw agreed' }));
    await p.waitForTimeout(2500);
    await p.click('text=Continue').catch(() => {});
    await p.waitForFunction(() => window.__gamb1t.store.getState().screen === 'title', null, { timeout: 30000 });
    const after = await p.evaluate(() => JSON.parse(localStorage.getItem('gamb1t-profile')).events.length);
    if (after !== before + 1) throw new Error(`event not recorded ${before} -> ${after}`);
  });
  // touch devices: the joystick moves Levy
  const tctx = await b.newContext({ viewport: { width: 900, height: 600 }, hasTouch: true, isMobile: true });
  const t = await tctx.newPage();
  t.on('pageerror', (e) => errors.push('TOUCH ' + e.message));
  await step('touch controls', async () => {
    await p.close();
    await t.bringToFront();
    await t.goto(process.env.GAMB1T_URL || 'http://localhost:5173/');
    await t.waitForFunction(() => window.__gamb1t, null, { timeout: 90000 });
    await t.waitForTimeout(2500);
    await t.evaluate(() => window.__gamb1t.store.getState().updateSettings({ cutscenes: 'off' }));
    await t.tap('body'); await t.waitForTimeout(400);
    await t.tap('text=New Journey'); await t.waitForTimeout(400);
    await t.tap('text=Skip the training').catch(() => {});
    await t.tap('text=Begin the Journey');
    await t.waitForFunction(() => window.__gamb1t.store.getState().screen === 'world' && !window.__gamb1t.store.getState().busy, null, { timeout: 120000 });
    await t.waitForSelector('.tc-buttons', { timeout: 5000 });
    const p0 = await t.evaluate(() => window.__gamb1t.flow.getWorldStage().pos.toArray());
    await t.evaluate(() => window.__gamb1t.flow.getWorldStage().touchMove.set(0, -1));
    await t.waitForTimeout(1500);
    await t.evaluate(() => window.__gamb1t.flow.getWorldStage().touchMove.set(0, 0));
    const p1 = await t.evaluate(() => window.__gamb1t.flow.getWorldStage().pos.toArray());
    if (Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) < 1) throw new Error('joystick did not move Levy');
  });
  console.log("ERRORS", errors.length, JSON.stringify(errors.slice(0, 8)));
  process.exitCode = errors.length ? 1 : 0;
  await b.close();
})();
