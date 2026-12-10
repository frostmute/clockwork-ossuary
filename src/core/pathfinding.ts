import type { EnemyData, GameState, PropState } from './types';

export interface Footprint { id?: string; x: number; y: number; w: number; h: number }

/** Fixed neighbor order (N, E, S, W) keeps BFS tie-breaks deterministic. */
export const NEIGHBOR_ORDER: Array<{ dx: number; dy: number }> = [
  { dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }
];

function closedBarrier(prop: PropState | undefined): boolean {
  if (!prop) return false;
  if (prop.type === 'door' || prop.type === 'gate_key' || prop.type === 'gate_cw' || prop.type === 'secret') {
    return prop.open !== true;
  }
  return false;
}

/** Terrain shared by party movement, enemies and line of sight. */
export function terrainOpen(state: GameState, x: number, y: number): boolean {
  const tile = state.grid[y]?.[x];
  return tile !== undefined && tile !== '#' && !closedBarrier(state.props[`${x},${y}`]);
}

export function occupies(enemy: EnemyData, x: number, y: number): boolean {
  return enemy.hp > 0 && x >= enemy.x && x < enemy.x + enemy.w && y >= enemy.y && y < enemy.y + enemy.h;
}

/** Tile-level walkability: walls, closed barriers, the party tile, and other enemies' footprints all block. */
export function isWalkable(state: GameState, x: number, y: number, mover: Footprint): boolean {
  return terrainOpen(state, x, y)
    && (state.partyPos.x !== x || state.partyPos.y !== y)
    && !state.enemies.some((other) => other.id !== mover.id && occupies(other, x, y));
}

/** Does the mover's full w×h footprint fit at (x, y)? */
export function footprintFits(state: GameState, mover: Footprint, x: number, y: number): boolean {
  for (let oy = 0; oy < mover.h; oy++) {
    for (let ox = 0; ox < mover.w; ox++) {
      if (!isWalkable(state, x + ox, y + oy, mover)) return false;
    }
  }
  return true;
}

/**
 * Deterministic BFS distance field (in steps) over walkable tiles, rooted at
 * the party tile. Enemy occupancy is intentionally ignored here so crowds
 * cannot deadlock each other; closed doors, K-gates, and portcullises still
 * seal routes until opened.
 */
export function distanceField(state: GameState): number[][] {
  const dist: number[][] = Array.from({ length: state.height }, () => new Array<number>(state.width).fill(-1));
  const sx = state.partyPos.x;
  const sy = state.partyPos.y;
  const startRow = dist[sy];
  if (!startRow || startRow[sx] === undefined) return dist;
  startRow[sx] = 0;
  const queue: Array<{ x: number; y: number }> = [{ x: sx, y: sy }];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]!;
    const d = dist[cur.y]![cur.x]!;
    for (const n of NEIGHBOR_ORDER) {
      const nx = cur.x + n.dx;
      const ny = cur.y + n.dy;
      const row = dist[ny];
      if (!row || row[nx] !== -1) continue;
      if (!terrainOpen(state, nx, ny)) continue;
      row[nx] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** The single deterministic next step for an enemy footprint toward the party, or null to hold. */
export function nextEnemyStep(state: GameState, enemy: EnemyData): { dx: number; dy: number } | null {
  const field = distanceField(state);
  const here = field[enemy.y]?.[enemy.x] ?? -1;
  if (here < 0) return null; // unreachable: hold position
  let best: { dx: number; dy: number } | null = null;
  let bestDist = here;
  for (const n of NEIGHBOR_ORDER) {
    const nx = enemy.x + n.dx;
    const ny = enemy.y + n.dy;
    const d = field[ny]?.[nx] ?? -1;
    if (d >= 0 && d < bestDist && footprintFits(state, enemy, nx, ny)) {
      bestDist = d;
      best = { dx: n.dx, dy: n.dy };
    }
  }
  return best;
}
