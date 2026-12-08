import type { CharacterState, FloorData, GameState, PropState } from './types';

export const FLOOR_WIDTH = 32;
export const FLOOR_HEIGHT = 32;

const STARTING_PARTY: Array<Pick<CharacterState, 'id' | 'name' | 'className' | 'baseAtkCd'>> = [
  { id: 'c1', name: 'Aldric', className: 'Vanguard', baseAtkCd: 2.0 },
  { id: 'c2', name: 'Mera', className: 'Horologist', baseAtkCd: 1.6 },
  { id: 'c3', name: 'Saoirse', className: 'Chanter', baseAtkCd: 2.4 },
  { id: 'c4', name: 'Piet', className: 'Relic-Hunter', baseAtkCd: 1.4 }
];

/** Parse raw ASCII rows into a tile matrix. */
export function parseAsciiGrid(asciiGrid: string[], width: number, height: number): string[][] {
  if (asciiGrid.length !== height) {
    throw new Error(`asciiGrid has ${asciiGrid.length} rows, expected ${height}`);
  }
  return asciiGrid.map((row, y) => {
    if (row.length !== width) {
      throw new Error(`asciiGrid row ${y} has ${row.length} columns, expected ${width}`);
    }
    return row.split('');
  });
}

/** Build the initial GameState from validated floor data. Pure: no I/O. */
export function createInitialWorld(floor: FloorData, seed = 1337): GameState {
  const grid = parseAsciiGrid(floor.asciiGrid, floor.width, floor.height);
  const party: CharacterState[] = STARTING_PARTY.map((p, i) => ({
    ...p,
    hp: 100,
    maxHp: 100,
    row: (i < 2 ? 0 : 1) as 0 | 1,
    stance: p.className === 'Vanguard' ? 'shield' : 'normal',
    cooldown: 0,
    inventory: i === 0
      ? [{ invId: 1, name: 'Throwing Stone', kg: 4.2 }, { invId: 2, name: 'Rusty Key', kg: 0 }]
      : i === 1 ? [{ invId: 3, name: 'Rusty Key', kg: 0 }] : []
  }));

  return {
    floorId: floor.floorId,
    floorName: floor.name,
    width: floor.width,
    height: floor.height,
    tick: 0,
    seed,
    facing: floor.spawn.dir,
    partyPos: { x: floor.spawn.x, y: floor.spawn.y },
    party,
    grid,
    props: structuredClone(floor.props),
    containers: structuredClone(floor.containers),
    enemies: structuredClone(floor.enemies),
    groundItems: {},
    nextItemId: 4,
    stamps: {},
    runeQueue: [],
    chainA: false,
    chainB: false,
    spikesExtended: true,
    tallowMinutes: 12,
    saltRations: 2,
    victory: false,
    defeat: false,
    nearDanger: false
  };
}

/** Look up the prop registered at a tile, if any. */
export function propAt(state: GameState, x: number, y: number): PropState | undefined {
  return state.props[`${x},${y}`];
}
