import { describe, expect, it } from 'vitest';
import { createInitialWorld, propAt } from '../src/core/mapParser';
import floor1 from '../src/data/floor1.json';

const world = createInitialWorld(floor1 as never, 1337);

describe('mapParser', () => {
  it('parses floor1.json into a strict 32x32 tile matrix', () => {
    expect(world.width).toBe(32);
    expect(world.height).toBe(32);
    expect(world.grid).toHaveLength(32);
    for (const row of world.grid) expect(row).toHaveLength(32);
  });

  it('spawns the party at (15, 28) facing North (0)', () => {
    expect(world.partyPos).toEqual({ x: 15, y: 28 });
    expect(world.facing).toBe(0);
  });

  it('registers every prop at its exact coordinate', () => {
    expect(propAt(world, 5, 15)?.id).toBe('K1');
    expect(propAt(world, 22, 17)?.id).toBe('K2');
    expect(propAt(world, 23, 3)?.id).toBe('G3');
    expect(propAt(world, 6, 9)?.id).toBe('G4');
    expect(propAt(world, 3, 7)?.id).toBe('P1');
    expect(propAt(world, 10, 7)?.id).toBe('P2');
    expect(propAt(world, 6, 7)?.id).toBe('L1');
    expect(propAt(world, 26, 19)?.id).toBe('L2');
    expect(propAt(world, 8, 22)?.id).toBe('R7');
  });
});

it('gives each expedition independent props, loot and enemies', () => {
  const first = createInitialWorld(floor1 as never);
  const second = createInitialWorld(floor1 as never);
  first.props['23,3']!.open = true;
  first.containers['28,14']!.items.length = 0;
  first.enemies[0]!.hp = 0;
  expect(second.props['23,3']?.open).toBe(false);
  expect(second.containers['28,14']?.items[0]?.name).toBe('Heavy Bronze Gear');
  expect(second.enemies[0]?.hp).toBe(180);
});
