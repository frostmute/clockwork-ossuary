import { describe, expect, it } from 'vitest';
import { createInitialWorld } from '../src/core/mapParser';
import { dispatchAction, stepSimulation } from '../src/core/simulation';
import floor1 from '../src/data/floor1.json';

function freshWorld() {
  return createInitialWorld(floor1 as never, 1337);
}

describe('puzzles', () => {
  it('rejects Lever L1 while both plates are empty', () => {
    const state = freshWorld();
    state.partyPos = { x: 6, y: 8 };
    const { state: after } = dispatchAction(state, { type: 'INTERACT', tx: 6, ty: 7 });
    expect(after.props['6,9']?.open).toBe(false);
    expect(after.chainA).toBe(false);
  });

  it('opens G4 and engages Chain A when both plates hold heavy items', () => {
    const state = freshWorld();
    state.partyPos = { x: 3, y: 7 };
    let s = dispatchAction(state, { type: 'DROP_ITEM', invIdx: 0 }).state;
    s.partyPos = { x: 10, y: 7 };
    s.party[0]!.inventory.push({ invId: 99, name: 'Heavy Iron Ingot', kg: 5 });
    s = dispatchAction(s, { type: 'DROP_ITEM', invIdx: 1 }).state;
    s.partyPos = { x: 6, y: 8 };
    s = dispatchAction(s, { type: 'INTERACT', tx: 6, ty: 7 }).state;
    expect(s.props['3,7']?.pressed).toBe(true);
    expect(s.props['10,7']?.pressed).toBe(true);
    expect(s.props['6,9']?.open).toBe(true);
    expect(s.chainA).toBe(true);
    expect(s.props['23,3']?.open).toBe(false);
  });

  it('cycles spikes deterministically and disarms them via Lever L2', () => {
    const state = freshWorld();
    let s = state;
    for (let i = 0; i < 60; i++) stepSimulation(s, 0.05); // 60 ticks = 3.0 s
    expect(s.spikesExtended).toBe(false);
    s.partyPos = { x: 25, y: 19 };
    const { state: after } = dispatchAction(s, { type: 'INTERACT', tx: 26, ty: 19 });
    for (const prop of Object.values(after.props)) {
      if (prop.type === 'spikes') expect(prop.armed).toBe(false);
    }
  });

  it('raises G3 when the Heavy Bronze Gear is slotted and both chains are engaged', () => {
    const state = freshWorld();
    let s = state;
    s.chainA = true; // West wing lock already solved
    const carrier = s.party[0]!;
    carrier.inventory.push({ invId: 99, name: 'Heavy Bronze Gear', kg: 8.0 });
    s.partyPos = { x: 22, y: 3 };
    const { state: after } = dispatchAction(s, { type: 'INTERACT', tx: 22, ty: 3 });
    expect(after.props['22,3']?.slotted).toBe(true);
    expect(after.chainB).toBe(true);
    expect(after.props['23,3']?.open).toBe(true);
  });
});

it('releases a plate when its dropped weight is retrieved', () => {
  const state = freshWorld();
  state.partyPos = { x: 3, y: 7 };
  const dropped = dispatchAction(state, { type: 'DROP_ITEM', charIdx: 0, invIdx: 0 }).state;
  const moved = dispatchAction(dropped, { type: 'MOVE', dx: -1, dy: 0 }).state;
  expect(moved.props['3,7']?.pressed).toBe(true);
  const retrieved = dispatchAction(moved, { type: 'INTERACT', tx: 3, ty: 7 }).state;
  expect(retrieved.props['3,7']?.pressed).toBe(false);
  expect(retrieved.party[0]?.inventory.filter((item) => item.name === 'Throwing Stone')).toHaveLength(1);
});
