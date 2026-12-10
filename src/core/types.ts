export type Direction = 0 | 1 | 2 | 3; // 0=N, 1=E, 2=S, 3=W

export type GameEvent =
  | { type: 'LOG'; message: string; level: 'info' | 'warn' | 'combat' | 'loot' }
  | { type: 'SFX'; cue: 'step_stone' | 'step_water' | 'turn' | 'bump' | 'hit_light' | 'hit_heavy' | 'chime' | 'windup' }
  | { type: 'PARTY_HIT'; charId: string; damage: number }
  | { type: 'VICTORY' }
  | { type: 'DEFEAT' };

export type RuneGlyph = 'Ignis' | 'Lux' | 'Ferrum';

export type GameAction =
  | { type: 'MOVE'; dx: number; dy: number }
  | { type: 'TURN'; delta: -1 | 1 }
  | { type: 'INTERACT'; tx: number; ty: number }
  | { type: 'ATTACK'; charIdx: number }
  | { type: 'CAST_RUNE'; glyph: RuneGlyph }
  | { type: 'TOGGLE_STANCE'; charIdx: number }
  | { type: 'DROP_ITEM'; charIdx?: number; invIdx: number }
  | { type: 'REFILL_TALLOW' }
  | { type: 'CAMP' }
  | { type: 'SET_STAMP'; x: number; y: number; stamp: 'skull' | 'chest' | 'gate' | null };

export type PropType =
  | 'door' | 'gate_key' | 'gate_cw' | 'secret' | 'plate'
  | 'lever' | 'gear_socket' | 'brazier' | 'spikes' | 'container';

export interface PropState {
  type: PropType;
  id: string;
  open?: boolean;
  pressed?: boolean;
  active?: boolean;
  slotted?: boolean;
  armed?: boolean;
  minKg?: number;
}

export interface ItemData {
  name: string;
  kg: number;
}

export interface ContainerData {
  id: string;
  label: string;
  items: ItemData[];
}

export interface EnemyData {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  armor: number;
  dmg: number;
  cd: number;
  telegraph: number;
  weakFire: boolean;
  shieldedFront: boolean;
  facing: Direction;
  summonedAdd?: boolean;
  windupRemaining?: number;        // seconds left in the current wind-up telegraph
  pendingVictimId?: string | null; // victim locked in at wind-up start
}

export interface FloorData {
  floorId: number;
  name: string;
  width: number;
  height: number;
  spawn: { x: number; y: number; dir: Direction };
  asciiGrid: string[];
  props: Record<string, PropState>;       // key is "x,y"
  containers: Record<string, ContainerData>;
  enemies: EnemyData[];
}

export interface ItemState extends ItemData {
  invId: number;
}

export interface CharacterState {
  id: string;
  name: string;
  className: 'Vanguard' | 'Horologist' | 'Chanter' | 'Relic-Hunter';
  hp: number;
  maxHp: number;
  row: 0 | 1;                 // 0 = front, 1 = back
  stance: 'shield' | 'normal';
  baseAtkCd: number;          // seconds
  cooldown: number;           // seconds remaining
  inventory: ItemState[];
}

export type EncumbranceTier = 'Nimble' | 'Burdened' | 'Overloaded';

export interface GameState {
  floorId: number;
  floorName: string;
  width: number;
  height: number;
  tick: number;                       // fixed-timestep ticks since start
  seed: number;                       // Mulberry32 PRNG state
  facing: Direction;
  partyPos: { x: number; y: number }; // party anchor tile
  party: CharacterState[];
  grid: string[][];                   // grid[y][x]
  props: Record<string, PropState>;
  containers: Record<string, ContainerData>;
  enemies: EnemyData[];
  groundItems: Record<string, ItemState[]>;
  nextItemId: number;
  stamps: Record<string, 'skull' | 'chest' | 'gate'>; // automap pins, key "x,y"
  runeQueue: RuneGlyph[];             // Chanter's chime sequence; resolves on the 3rd glyph
  chainA: boolean;                    // Counterweight chain (West wing)
  chainB: boolean;                    // Bronze Gear chain (East wing)
  spikesExtended: boolean;
  tallowMinutes: number;              // lantern oil remaining
  saltRations: number;
  victory: boolean;
  defeat: boolean;
  nearDanger: boolean;                // consumed by audio.tickSynth
}
