import type { GameEvent, GameState, PropState } from './types';
import { propAt } from './mapParser';

/** A dropped item or standing party member can depress a plate. */
export function setPlate(state: GameState, plate: PropState, pressedByKg: number, events: GameEvent[]): void {
  if (plate.type !== 'plate' || plate.pressed) return;
  if ((plate.minKg ?? 4.0) > pressedByKg) return;
  plate.pressed = true;
  events.push({ type: 'SFX', cue: 'chime' });
  events.push({ type: 'LOG', message: `${plate.id} depresses with a heavy stone click.`, level: 'info' });
}

/** Toggle a lever; evaluated after plate states are updated. */
export function toggleLever(state: GameState, lever: PropState, events: GameEvent[]): void {
  if (lever.type !== 'lever') return;
  lever.active = !lever.active;
  evaluateGateChains(state, events);
}

/** Gate-chain resolution: the heart of the Counterweight + Bronze Gear locks. */
export function evaluateGateChains(state: GameState, events: GameEvent[]): void {
  const p1 = state.props['3,7'];
  const p2 = state.props['10,7'];
  const l1 = state.props['6,7'];
  const g4 = state.props['6,9'];
  const gh1 = state.props['22,3'];
  const g3 = state.props['23,3'];

  // Chain A: both plates pressed and Lever L1 pulled -> G4 opens, half of G3's chain engages.
  if (p1?.pressed && p2?.pressed && l1?.active) {
    if (!state.chainA) {
      state.chainA = true;
      if (g4) g4.open = true;
      events.push({ type: 'LOG', message: 'Counterweight Chain A engages; G4 grinds open.', level: 'info' });
    }
  }

  // Chain B: the Heavy Bronze Gear slotted into the housing beside G3.
  if (gh1?.slotted) {
    state.chainB = true;
  }

  // G3 rises only when both independent locks are engaged.
  if (state.chainA && state.chainB && g3 && !g3.open) {
    g3.open = true;
    events.push({ type: 'VICTORY' });
    events.push({ type: 'LOG', message: 'Portcullis G3 rises. The descent to Floor 2 lies open.', level: 'info' });
  }
}

/** Spike grates cycle every 3.0 s (60 ticks at FIXED_DT = 0.05). */
export const SPIKE_CYCLE_TICKS = 60;

export function tickSpikes(state: GameState, events: GameEvent[]): void {
  if (state.tick % SPIKE_CYCLE_TICKS !== 0) return;
  const anyArmed = Object.values(state.props).some((p) => p.type === 'spikes' && p.armed !== false);
  state.spikesExtended = !state.spikesExtended && anyArmed;
  for (const prop of Object.values(state.props)) {
    if (prop.type === 'spikes') prop.armed = state.spikesExtended;
  }
  if (!state.spikesExtended) return;
  // TODO(implementation): damage party/enemies standing on extended spike tiles (18 DMG).
  void events;
}

/** Interact with any prop tile: doors, keys, secrets, levers, gear sockets. */
export function interactProp(state: GameState, x: number, y: number, events: GameEvent[]): void {
  const prop = propAt(state, x, y);
  if (!prop) return;
  switch (prop.type) {
    case 'door':
    case 'secret':
      prop.open = true;
      events.push({ type: 'SFX', cue: 'bump' });
      break;
    case 'gate_key': {
      const hasKey = state.party.some((c) => c.inventory.some((i) => i.name === 'Rusty Key'));
      // TODO(implementation): consume the correct numbered Rusty Key (G1/G2, K1/K2).
      if (hasKey && !prop.open) {
        prop.open = true;
        events.push({ type: 'SFX', cue: 'chime' });
      }
      break;
    }
    case 'lever':
      toggleLever(state, prop, events);
      break;
    case 'gear_socket': {
      const carrier = state.party.find((c) => c.inventory.some((i) => i.name === 'Heavy Bronze Gear'));
      if (carrier && !prop.slotted) {
        carrier.inventory = carrier.inventory.filter((i) => i.name !== 'Heavy Bronze Gear');
        prop.slotted = true;
        evaluateGateChains(state, events);
      }
      break;
    }
    case 'plate':
      // Plates depress from occupancy, not interaction; handled by stepSimulation.
      break;
    default:
      break;
  }
}
