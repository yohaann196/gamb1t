import { describe, expect, it } from 'vitest';
import * as S from './scripts';
import { LEGEND_BY_ID } from '../data/legends';
import { HERO } from '../adventure/state';
import { REGIONS, WANDERERS } from '../adventure/world';
import type { CutsceneScript } from './types';
import { GLADIATORS, GUARDS } from '../adventure/story';
import { COSMETICS } from '../data/cosmetics';
import { SECRETS } from '../chess/secrets';
import { PEDDLERS } from '../adventure/peddlers';
import { FAMOUS_GAMES } from '../adventure/famous';

const hero: S.Actor = { name: HERO.name, short: HERO.short, portrait: HERO.portrait, color: HERO.color, lines: HERO.lines as any };
const actor = (id: string): S.Actor => ({ name: LEGEND_BY_ID[id].name, portrait: LEGEND_BY_ID[id].portrait, color: LEGEND_BY_ID[id].color, lines: LEGEND_BY_ID[id].lines });

function valid(sc: CutsceneScript) {
  expect(sc.shots.length).toBeGreaterThan(0);
  for (const shot of sc.shots) {
    if (shot.type !== 'dialogue') expect((shot as { duration: number }).duration).toBeGreaterThan(0);
    if (shot.type === 'dialogue' || (shot.type === 'closeup' && shot.text)) expect((shot as { text: string }).text.length).toBeGreaterThan(0);
    if (shot.type === 'lineup') expect(shot.actors.length).toBeGreaterThan(0);
  }
}

describe('cutscene scripts', () => {
  it('every boss has a full story and every realm boss is covered', () => {
    for (const r of REGIONS) if (r.boss) expect(S.BOSS_STORY[r.boss], r.boss).toBeTruthy();
    for (const id of S.BOSS_ORDER) {
      const st = S.BOSS_STORY[id];
      expect(st.intro.length).toBeGreaterThanOrEqual(4);
      expect(st.memory && st.fall && st.lastStand && st.entry).toBeTruthy();
      if (id !== 'mugnus') expect(st.spare && st.absorb && st.epiSpared && st.epiAbsorbed).toBeTruthy();
    }
    for (const w of WANDERERS) expect(S.WANDERER_STORY[w.legend], w.legend).toBeTruthy();
  });

  it('builds well-formed scripts for every situation', () => {
    valid(S.prologueCutscene(hero));
    valid(S.barrierBreakCutscene(hero));
    for (const id of S.BOSS_ORDER) {
      const L = LEGEND_BY_ID[id];
      const reg = REGIONS.find((r) => r.boss === id)!;
      valid(S.realmEntryCutscene(hero, reg.id, id, reg.chapter, reg.blurb));
      valid(S.bossIntroCutscene(hero, L, reg.name, id === 'mugnus'));
      valid(S.bossIntroCutscene(hero, L, reg.name, id === 'mugnus', true));
      valid(S.phaseCutscene(actor(id), 'Phase', 'A line.', 0, id, false));
      valid(S.phaseCutscene(actor(id), 'Phase', 'A line.', 1, id, true));
      valid(S.lastStandCutscene(actor(id), id));
      valid(S.bossFallCutscene(hero, L, true));
      valid(S.queenLostCutscene(hero, actor(id), id));
      if (id !== 'mugnus') {
        valid(S.choiceAftermath(hero, L, 'spared', 'Tech'));
        valid(S.choiceAftermath(hero, L, 'absorbed', 'Tech'));
      }
    }
    for (const w of WANDERERS) {
      valid(S.wandererIntroCutscene(hero, LEGEND_BY_ID[w.legend]));
      valid(S.wandererOutroCutscene(hero, LEGEND_BY_ID[w.legend], true));
      valid(S.wandererOutroCutscene(hero, LEGEND_BY_ID[w.legend], false));
    }
    for (const kind of ['peacemaker', 'devourer', 'champion'] as const) valid(S.endingCutscene(hero, kind, { spared: ['tahl'], absorbed: ['kasparoth'] }));
    for (const id of Object.keys(S.MOMENT_TEXT)) {
      valid(S.momentCutscene(id as any, 'player', hero, actor('tahl'), 'Rxh7+', false, 'tahl'));
      valid(S.momentCutscene(id as any, 'enemy', hero, actor('tahl'), 'Rxh7+', true));
    }
    valid(S.desperationCutscene(hero));
    valid(S.techniqueCutscene(hero, "Oracle's Eye", '眼', 'oracle', false));
    valid(S.techniqueCutscene(hero, "Oracle's Eye", '眼', 'oracle', true));
    valid(S.heroDefeatCutscene(hero, null));
    valid(S.encounterCutscene(hero, { name: 'Knight Rider', title: 'x', piece: 'n' }, true, true));
    valid(S.shrineCutscene(hero, true, 'Meadow'));
    valid(S.loreCutscene('Old words.'));
    valid(S.promotionCutscene(hero, 'Sir Galen', 'n', 'Elite'));
    valid(S.milestoneCutscene(hero, 1500));
    valid(S.fallenTroopCutscene(hero, 'Sir Galen', 'n'));
    for (const pair of Object.values(GUARDS))
      for (const g of pair) {
        valid(S.guardIntroCutscene(hero, g, true));
        valid(S.guardIntroCutscene(hero, g, false));
        valid(S.guardOutroCutscene(hero, g, true, 0));
        valid(S.guardOutroCutscene(hero, g, false, 2));
      }
    for (const id of S.BOSS_ORDER) for (const f of S.BOSS_ORDER) if (f !== id) valid(S.mourningCutscene(id, f, 'absorbed'));
    valid(S.colosseumCutscene(hero));
    GLADIATORS.forEach((g, i) => {
      valid(S.gladiatorIntroCutscene(hero, g, i, GLADIATORS.length));
      valid(S.gladiatorOutroCutscene(hero, g, true, i === GLADIATORS.length - 1));
    });
    valid(S.unlockCutscene(hero, [COSMETICS[1], COSMETICS[2]]));
    valid(S.bossIntroCutscene(hero, LEGEND_BY_ID.tahl, 'Forest', false, false, 3));
    valid(S.passantFirstDeathCutscene(hero, actor('tahl')));
    valid(S.passantFirstDeathCutscene(hero, null));
    valid(S.passantReviveCutscene(hero, actor('kasparoth')));
    valid(S.passantBackstoryCutscene(hero, false));
    valid(S.passantBackstoryCutscene(hero, true));
    for (const id of S.BOSS_ORDER) valid(S.passantThroneCutscene(hero, id, 3));
    valid(S.passantRevealCutscene(hero));
    valid(S.passantFinaleCutscene(hero));
    valid(S.passantCameoCutscene(hero));
    for (let i = 0; i < 3; i++) {
      valid(S.sightingIntroCutscene(hero, i));
      valid(S.sightingOutroCutscene(hero, i, true));
      valid(S.sightingOutroCutscene(hero, i, false));
    }
    valid(S.mothershipIntroCutscene(hero));
    valid(S.mothershipOutroCutscene(hero, true));
    valid(S.mothershipOutroCutscene(hero, false));
    for (const k of ['blunder', 'first_capture', 'check_given', 'checked', 'promotion', 'time_pressure', 'taunt'] as const) valid(S.beatCutscene(k, hero, actor('nakamora')));
    valid(S.colosseumWalkoutCutscene('x', GLADIATORS[0]));
    valid(S.chestCutscene(hero));
    valid(S.endingCutscene(hero, 'peacemaker', { spared: ['tahl'], absorbed: [], alien: true }));
    valid(S.alienGambitCutscene(hero));
    valid(S.wittyTwistCutscene(hero));
    valid(S.trainingIntroCutscene(hero));
    const fin = S.grandFinaleCutscene(hero);
    valid(fin);
    const secs = fin.shots.reduce((a, x) => a + ((x as { duration?: number }).duration ?? 0), 0);
    expect(secs).toBeGreaterThan(595);
    expect(secs).toBeLessThan(605);
    for (const g of FAMOUS_GAMES) valid(S.famousGameCutscene(hero, g));
    valid(S.trainingStepCutscene(hero, 0, 'Find Your Feet', 'Walk.'));
    valid(S.wittyCameoCutscene(hero));
    valid(S.wittyCameoOutroCutscene(hero, true));
    valid(S.wittyCameoOutroCutscene(hero, false));
    valid(S.thronesLessonCutscene(hero));
    valid(S.graduationCutscene(hero));
    for (const p of PEDDLERS) valid(S.peddlerIntroCutscene(hero, p));
    for (let i = 0; i < 4; i++) {
      valid(S.ambushIntroCutscene(hero, i));
      valid(S.ambushOutroCutscene(hero, i, true));
      valid(S.ambushOutroCutscene(hero, i, false));
    }
    valid(S.orbitIntroCutscene(hero));
    valid(S.orbitOutroCutscene(hero, true));
    valid(S.orbitOutroCutscene(hero, false));
    valid(S.wittyFateCutscene(hero, 'redeemed'));
    valid(S.wittyFateCutscene(hero, 'caged'));
    valid(S.checkersIntroCutscene(hero));
    for (const r of ['win', 'loss', 'draw'] as const) valid(S.checkersOutroCutscene(hero, r));
    valid(S.endingCutscene(hero, 'champion', { spared: ['tahl'], absorbed: ['fyscher'], alien: true, witty: 'redeemed', champion: true, secrets: [3, 12] }));
    valid(S.martianGambitCutscene(hero));
    valid(S.alienDropCutscene(hero, 1200));
    valid(S.holyHellCutscene(hero));
    for (const x of SECRETS) for (const by of ['player', 'enemy'] as const) for (const f of [true, false]) valid(S.secretCutscene(x.id, by, hero, actor('tahl'), f));
  });
});

describe('grudge lines', () => {
  it('say one throne, not one thrones', async () => {
    const { arrivalLine } = await import('./scripts');
    expect(arrivalLine('You took {n} thrones and left a trail.', 1)).toBe('You took one throne and left a trail.');
    expect(arrivalLine('{n} thrones. Sit.', 1)).toBe('One throne. Sit.');
    expect(arrivalLine('{n} thrones. Sit.', 4)).toBe('4 thrones. Sit.');
    expect(arrivalLine("the light from {n} friends' eyes", 1)).toBe("the light from one friend's eyes");
  });
});
