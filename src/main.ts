import { dispatchAction, FIXED_DT, stepSimulation } from './core/simulation';
import type { FloorData, GameAction } from './core/types';
import { HudController } from './ui/hudController';
import { createInitialWorld } from './core/mapParser';
import floor1 from './data/floor1.json';

let gameState = createInitialWorld(floor1 as FloorData);
const hud = new HudController((action: GameAction) => {
  const result = dispatchAction(gameState, action);
  gameState = result.state;
  hud.processEvents(result.events);
  hud.render(gameState);
});
hud.bind(() => gameState);
hud.render(gameState);

const TICK_MS = FIXED_DT * 1000;
let accumulator = 0;
let lastTime: number | undefined;

function frame(now: number): void {
  accumulator += Math.min(100, now - (lastTime ?? now));
  lastTime = now;
  let stepped = false;
  while (accumulator >= TICK_MS) {
    hud.processEvents(stepSimulation(gameState));
    accumulator -= TICK_MS;
    stepped = true;
  }
  if (stepped) hud.render(gameState);
  if (!gameState.victory && !gameState.defeat) requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
