import { createInitialWorld } from '../../src/core/mapParser';
import { footprintAdjacent, nearestTarget } from '../../src/core/combat';
import { NEIGHBOR_ORDER, terrainOpen } from '../../src/core/pathfinding';
import { dispatchAction, stepSimulation } from '../../src/core/simulation';
import type { FloorData, GameAction, GameEvent, GameState } from '../../src/core/types';
import floor1 from '../../src/data/floor1.json';

export type RouteInput = GameAction | { type: 'TICK' };

export function playFloor1(record?: (input: RouteInput, state: GameState) => void) {
  let state = createInitialWorld(floor1 as FloorData);
  const spawn = state.partyPos;
  const events: GameEvent[] = [];

  function act(action: GameAction) {
    const result = dispatchAction(state, action);
    state = result.state;
    events.push(...result.events);
    record?.(action, state);
  }

  function tick(count: number) {
    for (let i = 0; i < count; i++) {
      events.push(...stepSimulation(state));
      record?.({ type: 'TICK' }, state);
    }
  }

  function fight() {
    for (let elapsed = 0; elapsed < 800; elapsed += 4) {
      if (!state.enemies.some((enemy) => enemy.hp > 0 && footprintAdjacent(state, enemy))) return;
      if (state.defeat) throw new Error('The party fell in combat.');
      if (nearestTarget(state, 4) && state.party[2]!.cooldown === 0) {
        for (let i = 0; i < 3; i++) act({ type: 'CAST_RUNE', glyph: 'Ignis' });
      }
      for (const charIdx of [0, 1]) {
        if (state.party[charIdx]!.cooldown === 0) act({ type: 'ATTACK', charIdx });
      }
      tick(4);
    }
    throw new Error('Combat did not resolve.');
  }

  function walk(x: number, y: number) {
    // Plan from the visible terrain, then issue one normal movement per tile.
    type Move = Extract<GameAction, { type: 'MOVE' }>;
    const queue = [{ ...state.partyPos, moves: [] as Move[] }];
    const visited = new Set([`${state.partyPos.x},${state.partyPos.y}`]);
    for (const tile of queue) {
      if (tile.x === x && tile.y === y) {
        for (const move of tile.moves) {
          fight();
          const previous = state.partyPos;
          act(move);
          if (state.partyPos === previous) {
            throw new Error(`Movement blocked on the way to ${x},${y}.`);
          }
          tick(4);
        }
        return;
      }
      for (const { dx, dy } of NEIGHBOR_ORDER) {
        const nx = tile.x + dx;
        const ny = tile.y + dy;
        const key = `${nx},${ny}`;
        if (visited.has(key) || !terrainOpen(state, nx, ny)) continue;
        visited.add(key);
        queue.push({ x: nx, y: ny, moves: [...tile.moves, { type: 'MOVE', dx, dy: -dy }] });
      }
    }
    throw new Error(`No route from ${state.partyPos.x},${state.partyPos.y} to ${x},${y}.`);
  }

  const interact = (tx: number, ty: number) => act({ type: 'INTERACT', tx, ty });
  const gateOpen = () => state.props['23,3']?.open;

  act({ type: 'MOVE', dx: -1, dy: 0 }); // Wall west of spawn.
  const wallBlocked = state.partyPos;
  interact(22, 3); // Out of reach.
  walk(15, 27);
  interact(14, 27);
  walk(9, 22);
  interact(8, 22);
  walk(3, 23);
  interact(2, 23);
  walk(9, 19);
  interact(8, 19);
  walk(5, 16);
  act({ type: 'MOVE', dx: 0, dy: 1 }); // K1 is closed.
  const keyGateBlocked = state.partyPos;
  interact(5, 15);
  walk(7, 12);
  interact(8, 12);
  walk(21, 18);
  walk(22, 18);
  interact(22, 17);
  walk(27, 14);
  interact(28, 14);
  walk(21, 12);
  interact(21, 11);
  walk(22, 4);
  interact(22, 3);
  const afterB = { a: state.chainA, b: state.chainB, gate: gateOpen(), victory: state.victory };
  walk(23, 4);
  act({ type: 'MOVE', dx: 0, dy: 1 });
  const finalGateBlocked = state.partyPos;
  walk(10, 7);
  const drop = (name: string) => {
    const charIdx = state.party.findIndex((char) => char.inventory.some((item) => item.name === name));
    const invIdx = state.party[charIdx]?.inventory.findIndex((item) => item.name === name) ?? -1;
    if (invIdx < 0) throw new Error(`Missing ${name}.`);
    act({ type: 'DROP_ITEM', charIdx, invIdx });
  };
  drop('Serrated Halberd');
  walk(3, 7);
  drop('Throwing Stone');
  walk(5, 7);
  interact(6, 7);
  const afterBoth = { a: state.chainA, b: state.chainB, gate: gateOpen(), victory: state.victory };
  walk(6, 10); // Cross the newly opened G4.
  walk(23, 2);
  act({ type: 'MOVE', dx: 0, dy: -1 });
  tick(10);
  return { state, events, spawn, wallBlocked, keyGateBlocked, finalGateBlocked, afterB, afterBoth };
}
