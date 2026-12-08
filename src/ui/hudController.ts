import type { GameEvent, GameState } from '../core/types';

/** Binds GameState + GameEvent[] to the 4-zone diegetic HUD shell. */
export class HudController {
  constructor(private readonly root: HTMLElement) {
    void root;
  }

  processEvents(events: GameEvent[]): void {
    // TODO(implementation): log lines into the 4-line monospace parchment
    // chronicle; flash damage on portraits; chime feedback on SFX.
    void events;
  }

  render(state: GameState): void {
    // TODO(implementation): party panel, tallow gauge, compass, quill automap.
    void state;
  }
}
