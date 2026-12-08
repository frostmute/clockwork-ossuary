import { stepSimulation } from './core/simulation';
import type { GameEvent, GameState } from './core/types';
import { render } from './render/raycaster';
import { SoundEngine } from './audio/soundEngine';
import { HudController } from './ui/hudController';
import { createInitialWorld } from './core/mapParser';
import floor1 from './data/floor1.json';

const FIXED_DT = 0.05; // 50 ms deterministic tick

const gameState: GameState = createInitialWorld(floor1 as never, 1337);
const audio = new SoundEngine();
const hud = new HudController(document.getElementById('hud') as HTMLElement);

let accumulator = 0;
let lastTime = performance.now();

function frame(now: number): void {
  const frameDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += frameDt;

  while (accumulator >= FIXED_DT) {
    const events: GameEvent[] = stepSimulation(gameState, FIXED_DT);
    audio.processEvents(events);
    hud.processEvents(events);
    accumulator -= FIXED_DT;
  }

  audio.tickSynth(frameDt, gameState.nearDanger);
  render(gameState, now / 1000);
  hud.render(gameState);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
