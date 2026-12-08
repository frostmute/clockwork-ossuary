import { describe, expect, it } from 'vitest';
import { distanceField, footprintFits, nextEnemyStep } from '../src/core/pathfinding';
import { createInitialWorld } from '../src/core/mapParser';
import { stepSimulation } from '../src/core/simulation';
import floor1 from '../src/data/floor1.json';

function freshWorld() {
  return createInitialWorld(floor1 as never, 1337);
}

describe('pathfinding', () => {
  it('roots the distance field at the party tile and radiates in steps', () => {
    const state = freshWorld();
    const field = distanceField(state);
    expect(field[28]![15]).toBe(0); // spawn (15,28)
    expect(field[27]![15]).toBe(1); // one step north
  });

  it('holds enemies outside aggro range in place', () => {
    const state = freshWorld();
    const boss = state.enemies[0]!;
    for (let i = 0; i < 40; i++) stepSimulation(state, 0.05);
    expect(boss.x).toBe(19);
    expect(boss.y).toBe(5);
  });

  it('steps a Skitterer toward the party once it enters aggro range', () => {
    const state = freshWorld();
    const e1 = state.enemies.find((e) => e.id === 'e1')!;
    state.partyPos = { x: 5, y: 19 }; // West Cloister, within 8 tiles of e1 (4,17)
    const before = { x: e1.x, y: e1.y };
    for (let i = 0; i < 8; i++) stepSimulation(state, 0.05);
    expect(e1.x !== before.x || e1.y !== before.y).toBe(true);
  });

  it('refuses 2x2 footprints in 1-wide corridors', () => {
    const state = freshWorld();
    const boss = state.enemies[0]!;
    expect(footprintFits(state, boss, boss.x, boss.y)).toBe(true); // North Nave arena
    expect(footprintFits(state, boss, 14, 28)).toBe(false);        // spawn corridor '#S#'
  });

  it('the 2x2 Warden holds when the only reducing step is blocked by the party', () => {
    const state = freshWorld();
    const boss = state.enemies[0]!;
    state.partyPos = { x: 19, y: 7 }; // directly south of the boss footprint
    expect(nextEnemyStep(state, boss)).toBeNull();
  });
});
