import { terrainOpen, occupies } from '../core/pathfinding';
import type { GameState } from '../core/types';

export interface MapView {
  left: number;
  top: number;
  cols: number;
  rows: number;
}

export function drawMap(canvas: HTMLCanvasElement, state: GameState, view: MapView, labels = false): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width / view.cols;
  const h = canvas.height / view.rows;
  ctx.fillStyle = '#11161d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let row = 0; row < view.rows; row++) {
    for (let col = 0; col < view.cols; col++) {
      const x = col + view.left;
      const y = row + view.top;
      const tile = state.grid[y]?.[x];
      if (tile === undefined) continue;
      const key = `${x},${y}`;
      const prop = state.props[key];
      const container = state.containers[key];
      const dropped = state.groundItems[key]?.length;
      const enemy = state.enemies.find((candidate) => occupies(candidate, x, y));
      const party = state.partyPos.x === x && state.partyPos.y === y;
      const barrier = !terrainOpen(state, x, y);
      const active = prop?.pressed || prop?.active || prop?.slotted || prop?.open;
      const armed = prop?.type === 'spikes' && prop.armed && state.spikesExtended;
      let fill = tile === '~' ? '#23464e' : '#2b343d';
      if (barrier) fill = prop ? '#775335' : '#171d25';
      else if (active || tile === 'D') fill = '#346452';
      else if (container?.items.length || prop?.type === 'gear_socket' || dropped) fill = '#5c4930';
      else if (armed) fill = '#783c30';
      if (enemy) fill = enemy.windupRemaining ? '#ef984c' : '#9b4444';
      if (party) fill = '#d9c08c';

      ctx.fillStyle = fill;
      ctx.fillRect(col * w, row * h, w - 1, h - 1);
      if (!labels) continue;
      const marker = party ? ['▲', '▶', '▼', '◀'][state.facing]
        : enemy ? enemy.windupRemaining ? '!' : enemy.id === 'boss' ? 'W' : '×'
        : container?.items.length ? container.id : dropped && !prop ? '•' : prop?.id ?? (tile === 'D' ? '↓' : '');
      if (!marker) continue;
      ctx.fillStyle = party || enemy?.windupRemaining ? '#171d25' : '#fff0d3';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(marker, (col + 0.5) * w, (row + 0.5) * h);
    }
  }
}

export function renderAutomap(canvas: HTMLCanvasElement, state: GameState): void {
  drawMap(canvas, state, { left: 0, top: 0, cols: state.width, rows: state.height });
}
