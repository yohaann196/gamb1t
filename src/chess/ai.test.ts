import { describe, expect, it } from 'vitest';
import { blunderChance, depthFor, maxLossFor, temperatureFor } from './ai';

describe('engine strength curve', () => {
  it('a 2800 opponent searches deep and almost never strays from the best line', () => {
    expect(depthFor(2800)).toBeGreaterThanOrEqual(15);
    expect(temperatureFor(2800)).toBeLessThanOrEqual(5);
    expect(blunderChance(2800)).toBe(0);
    expect(maxLossFor(2800)).toBeLessThanOrEqual(60);
  });
  it('gets strictly stronger as the rating climbs', () => {
    for (let r = 600; r < 2800; r += 200) {
      expect(depthFor(r + 200)).toBeGreaterThanOrEqual(depthFor(r));
      expect(temperatureFor(r + 200)).toBeLessThan(temperatureFor(r));
      expect(maxLossFor(r + 200)).toBeLessThan(maxLossFor(r));
    }
  });
  it('only beginners make random blunders', () => {
    expect(blunderChance(1400)).toBe(0);
    expect(blunderChance(600)).toBeGreaterThan(0);
  });
});
