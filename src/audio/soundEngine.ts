import type { GameEvent } from '../core/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;

  /** Lazily create the AudioContext on first user gesture (browser policy). */
  private ensureContext(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!this.ctx) this.ctx = new AudioContext();
    return this.ctx;
  }

  processEvents(events: GameEvent[]): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    for (const event of events) {
      if (event.type === 'SFX') {
        // TODO(implementation): synthesized foley per cue (stone vs water steps,
        // turn clicks, wall bumps, weapon impacts, puzzle chimes).
      }
    }
  }

  /** Low-pass filtered dark-synth bassline; accelerates with nearDanger. */
  tickSynth(dtSec: number, nearDanger: boolean): void {
    // TODO(implementation): pulse tempo ramps inside the 4.5-tile danger radius.
    void dtSec;
    void nearDanger;
  }
}
