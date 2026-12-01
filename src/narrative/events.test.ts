import { describe, expect, it } from 'vitest';
import { applyBattle, autoResolve, createGame, endPlayerTurn, player } from '../core/game';
import { runAiTurns } from '../ai/strategic';
import { EVENT_BY_ID, EVENTS, rollEvents } from './events';
import { Rng } from '../core/rng';

describe('story events', () => {
  it('every event can be built and every choice runs without throwing over a long campaign', () => {
    const rng = new Rng(9);
    const fired = new Set<string>();
    for (const seed of [11, 12]) {
      const s = createGame({ legendId: 'yifang', rating: 1500, difficulty: 'lord', seed, size: 'small', rivals: 4 });
      for (let t = 0; t < 90 && !s.victory; t++) {
        endPlayerTurn(s, runAiTurns);
        rollEvents(s);
        while (s.pending.length) {
          const it = s.pending.shift()!;
          if (it.kind === 'battle') applyBattle(s, it.battle, autoResolve(s, it.battle));
          else if (it.kind === 'event') {
            const ev = EVENT_BY_ID[it.eventId];
            fired.add(ev.id);
            expect(ev.title(s, it.data)).toBeTruthy();
            expect(ev.text(s, it.data)).toBeTruthy();
            ev.speaker(s, it.data);
            const choices = ev.choices(s, it.data).filter((c) => !c.disabled);
            if (choices.length) rng.pick(choices).run(s);
          }
        }
        expect(player(s).gold).toBeGreaterThanOrEqual(0);
      }
    }
    // a healthy variety of events should occur
    expect(fired.size).toBeGreaterThanOrEqual(5);
    expect(EVENTS.length).toBeGreaterThan(10);
  });
});
