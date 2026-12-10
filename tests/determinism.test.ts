import { describe, expect, it } from 'vitest';
import { createInitialWorld } from '../src/core/mapParser';
import { dispatchAction, stepSimulation } from '../src/core/simulation';
import type { GameAction } from '../src/core/types';
import floor1 from '../src/data/floor1.json';

const SCRIPT: GameAction[] = [
  { type: 'MOVE', dx: 0, dy: 1 },
  { type: 'MOVE', dx: 0, dy: -1 },
  { type: 'TURN', delta: 1 },
  { type: 'MOVE', dx: 0, dy: 1 },
  { type: 'ATTACK', charIdx: 0 },
  { type: 'TURN', delta: -1 },
  { type: 'ATTACK', charIdx: 1 },
  { type: 'SET_STAMP', x: 15, y: 20, stamp: 'skull' },
  { type: 'MOVE', dx: -1, dy: 0 },
  { type: 'TOGGLE_STANCE', charIdx: 0 }
];

/** A scripted 200-tick expedition: the 10 actions interleaved with sim ticks. */
function runExpedition(seed: number): string {
  let state = createInitialWorld(floor1 as never, seed);
  for (let i = 0; i < 200; i++) {
    stepSimulation(state, 0.05);
    const action = SCRIPT[i % SCRIPT.length]!;
    state = dispatchAction(state, action).state;
    if (state.victory || state.defeat) break;
  }
  return JSON.stringify(state);
}

describe('determinism', () => {
  it('replays identically from the same initial seed (1337)', () => {
    const runA = runExpedition(1337);
    const runB = runExpedition(1337);
    expect(runA).toBe(runB);
  });
});
