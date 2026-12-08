import { isWalkable } from './pathfinding';
import { FIXED_DT, tickTimer } from './clock';
import { evaluateGateChains, interactProp, updatePlates, tickSpikes } from './puzzles';
import { partyAttack, tickEnemies } from './combat';
import { castRune } from './runic';
import type { GameAction, GameEvent, GameState } from './types';

export { FIXED_DT } from './clock';

/** Deep-clone via JSON: deterministic, no structuredClone/browser APIs. */
export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export const DIR_VECTORS = [
  { dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }
] as const;

export function dispatchAction(state: GameState, action: GameAction): { state: GameState; events: GameEvent[] } {
  if (state.victory || state.defeat) return { state, events: [] };
  const next = cloneState(state);
  const events: GameEvent[] = [];

  switch (action.type) {
    case 'MOVE': {
      const v = DIR_VECTORS[next.facing];
      const strafe = DIR_VECTORS[((next.facing + 1) % 4) as GameState["facing"]];
      const step = action.dy !== 0 ? v : strafe; // dy: forward/back, dx: strafe
      const sign = action.dy !== 0 ? Math.sign(action.dy) : Math.sign(action.dx);
      const nx = next.partyPos.x + step.dx * sign;
      const ny = next.partyPos.y + step.dy * sign;
      const tile = next.grid[ny]?.[nx];
      if (sign === 0) break;
      if (!isWalkable(next, nx, ny, { x: nx, y: ny, w: 1, h: 1 })) {
        events.push({ type: 'SFX', cue: 'bump' });
        events.push({ type: 'LOG', message: 'Blocked.', level: 'warn' });
      } else {
        next.partyPos = { x: nx, y: ny };
        events.push({ type: 'SFX', cue: tile === '~' ? 'step_water' : 'step_stone' });
        if (tile === 'D' && next.chainA && next.chainB) {
          next.victory = true;
          events.push({ type: 'VICTORY' });
        }
      }
      break;
    }
    case 'TURN': {
      next.facing = (((next.facing + action.delta) % 4 + 4) % 4) as GameState['facing'];
      events.push({ type: 'SFX', cue: 'turn' });
      break;
    }
    case 'INTERACT':
      interactProp(next, action.tx, action.ty, events);
      break;
    case 'ATTACK':
      partyAttack(next, action.charIdx, events);
      break;
    case 'CAST_RUNE':
      castRune(next, action.glyph, events);
      break;
    case 'TOGGLE_STANCE': {
      const char = next.party[action.charIdx];
      if (char) char.stance = char.stance === 'shield' ? 'normal' : 'shield';
      break;
    }
    case 'DROP_ITEM': {
      const char = action.charIdx === undefined
        ? next.party.find((c) => c.inventory[action.invIdx])
        : next.party[action.charIdx];
      const item = char?.inventory[action.invIdx];
      if (char && item) {
        char.inventory.splice(action.invIdx, 1);
        const key = `${next.partyPos.x},${next.partyPos.y}`;
        (next.groundItems[key] ??= []).push(item);
        events.push({ type: 'LOG', message: `${char.name} drops the ${item.name} (${item.kg} kg).`, level: 'info' });
      }
      break;
    }
    case 'REFILL_TALLOW':
      next.tallowMinutes = Math.min(12, next.tallowMinutes + 6); // Tallow Flask: +50% oil
      break;
    case 'CAMP':
      // TODO(implementation): spend Salt Rations, clear nearby tiles, ambush risk.
      if (next.saltRations > 0) {
        next.saltRations -= 1;
        next.party.forEach((c) => { c.hp = Math.min(c.maxHp, c.hp + 25); });
      }
      break;
    case 'SET_STAMP': {
      const key = `${action.x},${action.y}`;
      if (action.stamp === null) delete next.stamps[key];
      else next.stamps[key] = action.stamp;
      break;
    }
  }

  updatePlates(next, events);
  evaluateGateChains(next, events);
  return { state: next, events };
}

/** Advance the simulation by one fixed tick. */
export function stepSimulation(state: GameState, dtSec = FIXED_DT): GameEvent[] {
  if (dtSec !== FIXED_DT) throw new RangeError('Simulation requires a fixed time step.');
  const events: GameEvent[] = [];
  if (state.victory || state.defeat) return events;
  state.tick += 1;

  // Torch burn: 12 minutes of oil per torch, burning in real time.
  state.tallowMinutes = Math.max(0, state.tallowMinutes - dtSec / 60);

  // Cooldown sweeps tick down for every character.
  for (const char of state.party) {
    char.cooldown = tickTimer(char.cooldown);
  }

  tickSpikes(state);
  tickEnemies(state, events);
  updatePlates(state, events);
  evaluateGateChains(state, events);

  return events;
}
