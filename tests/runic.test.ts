import { describe, expect, it } from 'vitest';
import { castRune } from '../src/core/runic';
import { createInitialWorld } from '../src/core/mapParser';
import floor1 from '../src/data/floor1.json';

function freshWorld() {
  return createInitialWorld(floor1 as never, 1337);
}

describe('runic chimes', () => {
  it('queues glyphs without resolving before the third', () => {
    const state = freshWorld();
    castRune(state, 'Ignis', []);
    castRune(state, 'Lux', []);
    expect(state.runeQueue).toEqual(['Ignis', 'Lux']);
    expect(state.enemies[0]?.hp).toBe(180);
  });

  it('resolves the full Codex chord on the third glyph', () => {
    const state = freshWorld();
    const boss = state.enemies[0]!;
    state.partyPos = { x: 19, y: 7 }; // within chime range of the boss (19,5)
    castRune(state, 'Ignis', []);
    castRune(state, 'Lux', []);
    castRune(state, 'Ferrum', []);
    expect(state.runeQueue).toHaveLength(0);
    expect(boss?.hp).toBeLessThan(180);
    const chanter = state.party.find((c) => c.className === 'Chanter');
    expect(chanter?.cooldown).toBeGreaterThan(0);
  });

  it('doubles shock-chime damage against enemies standing in brine', () => {
    const wet = freshWorld();
    const dry = freshWorld();
    const wetEnemy = wet.enemies.find((e) => e.id === 'e4')!;
    const dryEnemy = dry.enemies.find((e) => e.id === 'e4')!;
    wet.partyPos = { x: 20, y: 16 }; // within 4 tiles of e4 (20,14)
    dry.partyPos = { x: 20, y: 16 };
    wet.grid[14]![20] = '~'; // e4's tile in brine
    dry.grid[14]![20] = '.'; // same tile lifted out of the brine
    const combo = ['Lux', 'Ferrum', 'Lux'] as const;
    for (const glyph of combo) castRune(wet, glyph, []);
    for (const glyph of combo) castRune(dry, glyph, []);
    const wetDamage = wetEnemy.maxHp - wetEnemy.hp;
    const dryDamage = dryEnemy.maxHp - dryEnemy.hp;
    expect(dryDamage).toBeGreaterThan(0);
    expect(wetDamage).toBe(dryDamage * 2);
  });

  it('respects the Chanter cooldown between chords', () => {
    const state = freshWorld();
    castRune(state, 'Ignis', []);
    castRune(state, 'Ignis', []);
    castRune(state, 'Ignis', []); // resolves, cooldown applied
    expect(state.runeQueue).toHaveLength(0);
    castRune(state, 'Lux', []);   // rejected: chanter not ready
    expect(state.runeQueue).toHaveLength(0);
  });
});
