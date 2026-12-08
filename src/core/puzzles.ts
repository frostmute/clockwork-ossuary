import type { GameEvent, GameState, ItemState } from './types';
import { propAt } from './mapParser';
import { occupies } from './pathfinding';

export function updatePlates(state: GameState, events: GameEvent[]): void {
  for (const [key, plate] of Object.entries(state.props)) {
    if (plate.type !== 'plate') continue;
    const [x = -1, y = -1] = key.split(',').map(Number);
    const occupied = key === `${state.partyPos.x},${state.partyPos.y}`
      || state.enemies.some((enemy) => occupies(enemy, x, y));
    const kg = (state.groundItems[key] ?? []).reduce((weight, item) => weight + item.kg, 0);
    const pressed = occupied || kg >= (plate.minKg ?? 4);
    if (pressed !== plate.pressed) {
      events.push({ type: 'LOG', message: `${plate.id} ${pressed ? 'depresses' : 'releases'}.`, level: 'info' });
      if (pressed) events.push({ type: 'SFX', cue: 'chime' });
      plate.pressed = pressed;
    }
  }
}

export function evaluateGateChains(state: GameState, events: GameEvent[]): void {
  const g3 = state.props['23,3'];
  if (state.chainA && state.chainB && g3 && !g3.open) {
    g3.open = true;
    events.push({ type: 'SFX', cue: 'chime' });
    events.push({ type: 'LOG', message: 'Portcullis G3 rises. The descent to Floor 2 lies open.', level: 'info' });
  }
}

function log(events: GameEvent[], message: string, level: 'info' | 'warn' | 'loot' = 'info'): void {
  events.push({ type: 'LOG', message, level });
}

function consumeItem(state: GameState, name: string): boolean {
  for (const char of state.party) {
    const index = char.inventory.findIndex((item) => item.name === name);
    if (index >= 0) {
      char.inventory.splice(index, 1);
      return true;
    }
  }
  return false;
}

export function collectItems(state: GameState, items: ItemState[], events: GameEvent[]): void {
  const carrier = state.party.find((char) => char.hp > 0);
  if (!carrier) return;
  for (const item of items) {
    carrier.inventory.push(item);
    log(events, `${carrier.name} picks up ${item.name} (${item.kg} kg).`, 'loot');
  }
}

export function interactProp(state: GameState, x: number, y: number, events: GameEvent[]): void {
  if (Math.abs(x - state.partyPos.x) + Math.abs(y - state.partyPos.y) > 1) {
    log(events, 'Too far to interact.', 'warn');
    return;
  }
  const key = `${x},${y}`;
  const prop = propAt(state, x, y);
  const container = state.containers[key];
  const dropped = state.groundItems[key];
  if (dropped?.length) {
    collectItems(state, dropped, events);
    delete state.groundItems[key];
  }
  if (container?.items.length) {
    collectItems(state, container.items.map((item) => ({ ...item, invId: state.nextItemId++ })), events);
    container.items = [];
  }

  switch (prop?.type) {
    case 'door':
    case 'secret':
      if (!prop.open) {
        prop.open = true;
        log(events, `${prop.id} opens.`);
      }
      break;
    case 'gate_key':
      if (prop.open) break;
      if (consumeItem(state, 'Rusty Key')) {
        prop.open = true;
        log(events, `A Rusty Key unlocks ${prop.id}.`);
      } else log(events, `${prop.id} requires a Rusty Key.`, 'warn');
      break;
    case 'lever':
      if (prop.id === 'L1' && !state.chainA) {
        if (state.props['3,7']?.pressed && state.props['10,7']?.pressed) {
          prop.active = state.chainA = true;
          const gate = state.props['6,9'];
          if (gate) gate.open = true;
          log(events, 'Counterweight Chain A engages. G4 grinds open.');
        } else log(events, 'L1 resists. Both pressure plates need weight.', 'warn');
      } else if (prop.id === 'L2') {
        prop.active = !prop.active;
        state.spikesExtended = !prop.active;
        for (const spike of Object.values(state.props)) {
          if (spike.type === 'spikes') spike.armed = !prop.active;
        }
        log(events, prop.active ? 'L2 disarms the spike grates.' : 'L2 re-arms the spike grates.');
      }
      break;
    case 'gear_socket':
      if (prop.slotted) break;
      if (consumeItem(state, 'Heavy Bronze Gear')) {
        prop.slotted = state.chainB = true;
        log(events, 'Heavy Bronze Gear seats in the housing. Chain B engages.');
      } else log(events, 'The housing requires the Heavy Bronze Gear.', 'warn');
      break;
  }
}

export const SPIKE_CYCLE_TICKS = 60;

export function tickSpikes(state: GameState): void {
  if (state.tick % SPIKE_CYCLE_TICKS !== 0 || state.props['26,19']?.active) return;
  state.spikesExtended = !state.spikesExtended;
}
