import { cooldownMultiplier, summonBellWardenAdd } from './combat';
import type { CharacterState, GameEvent, GameState, RuneGlyph } from './types';

/** The Chanter combines 3 brass tuning glyphs; the chime resolves on the third. */
export const RUNE_QUEUE_LIMIT = 3;

/** Chime reach: the chord strikes the nearest living enemy within this many tiles. */
export const CHIME_RANGE_TILES = 4;

function countGlyph(queue: RuneGlyph[], glyph: RuneGlyph): number {
  return queue.filter((g) => g === glyph).length;
}

/** Queue one glyph; resolve the combined chime on the third press. */
export function castRune(state: GameState, glyph: RuneGlyph, events: GameEvent[]): void {
  const chanter = state.party.find((c) => c.className === 'Chanter');
  if (!chanter || chanter.hp <= 0) {
    events.push({ type: 'LOG', message: 'No Chanter stands ready to weave the chime.', level: 'warn' });
    return;
  }
  if (chanter.cooldown > 0) {
    events.push({ type: 'LOG', message: `${chanter.name} is still recovering from the last chord.`, level: 'warn' });
    return;
  }
  state.runeQueue.push(glyph);
  events.push({ type: 'SFX', cue: 'chime' });
  events.push({ type: 'LOG', message: `${glyph} rings against the brass tuning glyphs.`, level: 'info' });
  if (state.runeQueue.length < RUNE_QUEUE_LIMIT) return;

  const combo = [...state.runeQueue];
  state.runeQueue = [];
  resolveChime(state, combo, chanter, events);
}

/**
 * Chime resolution (from the GDD's Chanter kit and Floor 1 counters):
 * - Ignis: fire damage and the only chime that ignores the tower shield
 *   (the written counter to front-shielded Brass Penitents).
 * - Lux: radiant damage plus lantern light (tallow).
 * - Ferrum: armor-shredding weight.
 * - Lux + Ferrum together: the shock chime, doubled against targets in brine
 *   (the written counter to the Flooded Cistern Skitterers).
 * - All three distinct: the full Chime Codex chord, +12 bonus damage.
 */
export function resolveChime(state: GameState, combo: RuneGlyph[], chanter: CharacterState, events: GameEvent[]): void {
  const ignis = countGlyph(combo, 'Ignis');
  const lux = countGlyph(combo, 'Lux');
  const ferrum = countGlyph(combo, 'Ferrum');

  let damage = ignis * 8 + ferrum * 6 + lux * 2;
  if (ignis > 0 && lux > 0 && ferrum > 0) damage += 12;
  const shock = lux > 0 && ferrum > 0;
  const lightMinutes = lux * 2;

  // Deterministic target: nearest living enemy, ties broken by array order.
  let target: GameState['enemies'][number] | undefined;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;
    const d = Math.hypot(enemy.x - state.partyPos.x, enemy.y - state.partyPos.y);
    if (d <= CHIME_RANGE_TILES && d < bestDist) {
      bestDist = d;
      target = enemy;
    }
  }

  chanter.cooldown = chanter.baseAtkCd * cooldownMultiplier(chanter);
  state.tallowMinutes = Math.min(12, state.tallowMinutes + lightMinutes);

  if (!target) {
    events.push({ type: 'LOG', message: 'The chime fades into the dark with no target in reach.', level: 'info' });
    return;
  }

  let dmg = damage;
  const wet = state.grid[target.y]?.[target.x] === '~';
  if (shock && wet) dmg *= 2;                                        // shock chime in brine
  if (ignis >= 2 && target.weakFire) dmg *= 2;                       // fire chimes vs Mire Skitterers
  if (target.shieldedFront && ignis === 0) dmg = Math.floor(dmg * 0.2); // tower shield vs non-fire chimes

  target.hp = Math.max(0, target.hp - dmg);
  events.push({ type: 'SFX', cue: 'chime' });
  events.push({ type: 'LOG', message: `The chime (${combo.join('+')}) strikes ${target.name} for ${dmg}.`, level: 'combat' });

  if (target.id === 'boss' && target.hp <= target.maxHp * 0.5 && !target.summonedAdd) {
    summonBellWardenAdd(state, target, events);
  }
  if (target.hp <= 0) {
    events.push({ type: 'LOG', message: `${target.name} collapses into scrap.`, level: 'combat' });
  }
}
