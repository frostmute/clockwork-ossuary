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
    const { state: after } = dispatchAction(state, { type: 'INTERACT', tx: 6, ty: 7 });
    expect(after.props['6,9']?.open).toBe(false);
    expect(after.chainA).toBe(false);
  });

  it('opens G4 and engages Chain A when P1 holds a heavy item and the party stands on P2', () => {
    const state = freshWorld();
    // Drop the Throwing Stone (4.2 kg) onto P1 (3,7).
    let s = state;
    // Walk to (3,7): east wing route stubbed; move party directly for the lock test.
    s.partyPos = { x: 3, y: 7 };
    let r = dispatchAction(s, { type: 'DROP_ITEM', invIdx: 0 });
    s = r.state;
    // Move the party onto P2 (10,7) and pull Lever L1 (6,7).
    s.partyPos = { x: 10, y: 7 };
    r = dispatchAction(s, { type: 'INTERACT', tx: 6, ty: 7 });
    s = r.state;
    expect(s.props['3,7']?.pressed).toBe(true);
    expect(s.props['10,7']?.pressed).toBe(true);
    expect(s.props['6,9']?.open).toBe(true);
    expect(s.chainA).toBe(true);
  });

  it('cycles spikes deterministically and disarms them via Lever L2', () => {
    const state = freshWorld();
    let s = state;
    for (let i = 0; i < 60; i++) stepSimulation(s, 0.05); // 60 ticks = 3.0 s
    expect(s.spikesExtended).toBe(false);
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
