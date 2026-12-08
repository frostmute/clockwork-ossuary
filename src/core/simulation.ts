import { propAt } from './mapParser';
import { evaluateGateChains, interactProp, setPlate, tickSpikes } from './puzzles';
import { partyAttack, tickEnemies } from './combat';
import { castRune } from './runic';
import type { GameAction, GameEvent, GameState } from './types';

export const FIXED_DT = 0.05; // 50 ms deterministic tick

/** Deep-clone via JSON: deterministic, no structuredClone/browser APIs. */
export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

const DIR_VECTORS: Array<{ dx: number; dy: number }> = [
  { dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }
];

export function dispatchAction(state: GameState, action: GameAction): { state: GameState; events: GameEvent[] } {
  const next = cloneState(state);
  const events: GameEvent[] = [];

  switch (action.type) {
    case 'MOVE': {
      const v = DIR_VECTORS[next.facing];
      const strafe = { dx: DIR_VECTORS[(next.facing + 1) % 4].dx, dy: DIR_VECTORS[(next.facing + 1) % 4].dy };
      const step = action.dy !== 0 ? v : strafe; // dy: forward/back, dx: strafe
      const sign = action.dy !== 0 ? Math.sign(action.dy) : Math.sign(action.dx);
      const nx = next.partyPos.x + step.dx * sign;
      const ny = next.partyPos.y + step.dy * sign;
      const tile = next.grid[ny]?.[nx];
      if (tile === '#' || tile === undefined) {
        events.push({ type: 'SFX', cue: 'bump' });
      } else {
        next.partyPos = { x: nx, y: ny };
        events.push({ type: 'SFX', cue: tile === '~' ? 'step_water' : 'step_stone' });
        // Standing on (or stepping onto) plates presses them.
        for (const prop of Object.values(next.props)) {
          if (prop.type === 'plate' && `${nx},${ny}` === propKeyOf(next, prop)) {
            setPlate(next, prop, heaviestKg(next), events);
          }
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
      const char = next.party.find((c) => c.inventory[action.invIdx]);
      const item = char?.inventory[action.invIdx];
      if (char && item) {
        char.inventory = char.inventory.filter((i) => i.invId !== item.invId);
        events.push({ type: 'LOG', message: `${char.name} drops the ${item.name} (${item.kg} kg).`, level: 'info' });
        evaluateGateChains(next, events); // a heavy item on a plate can hold a switch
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

  return { state: next, events };
}

function heaviestKg(state: GameState): number {
  return Math.max(0, ...state.party.flatMap((c) => c.inventory.map((i) => i.kg)));
}

function propKeyOf(state: GameState, prop: { id: string }): string {
  for (const [key, value] of Object.entries(state.props)) {
    if (value.id === prop.id) return key;
  }
  return '';
}

/** Advance the simulation by exactly dt seconds (call with FIXED_DT). */
export function stepSimulation(state: GameState, dtSec: number): GameEvent[] {
  const events: GameEvent[] = [];
  state.tick += 1;

  // Torch burn: 12 minutes of oil per torch, burning in real time.
  state.tallowMinutes = Math.max(0, state.tallowMinutes - dtSec / 60);

  // Cooldown sweeps tick down for every character.
  for (const char of state.party) {
    char.cooldown = Math.max(0, char.cooldown - dtSec);
  }

  tickSpikes(state, events);
  tickEnemies(state, dtSec, events);
  evaluateGateChains(state, events);

  return events;
}
