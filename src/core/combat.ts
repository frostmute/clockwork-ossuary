import { nextRandom } from './prng';
import { nextEnemyStep } from './pathfinding';
import type { CharacterState, Direction, EnemyData, EncumbranceTier, GameEvent, GameState, ItemState } from './types';

const NIMBLE_MULT = 1.0;
const BURDENED_MULT = 1.25;
const OVERLOADED_MULT = 1.6;
const BURDENED_KG = 14;

export function totalInventoryKg(char: CharacterState): number {
  return char.inventory.reduce((sum, i) => sum + i.kg, 0);
}

export function encumbranceTier(char: CharacterState): EncumbranceTier {
  const kg = totalInventoryKg(char);
  if (kg > BURDENED_KG + 4) return 'Overloaded'; // > 18 kg: no strafe-dodge, 160% cooldowns
  if (kg > BURDENED_KG) return 'Burdened';       // > 14 kg: 125% cooldowns
  return 'Nimble';
}

export function cooldownMultiplier(char: CharacterState): number {
  switch (encumbranceTier(char)) {
    case 'Overloaded': return OVERLOADED_MULT;
    case 'Burdened': return BURDENED_MULT;
    default: return NIMBLE_MULT;
  }
}

const FACING_VECTORS: Array<{ dx: number; dy: number }> = [
  { dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }
];

export type AttackArc = 'front' | 'side' | 'rear';

/**
 * Flanking-position scoring: which arc of the enemy the party attacks from,
 * measured against the enemy's current facing. The dominant axis from the
 * enemy footprint to the party tile decides the cardinal direction.
 */
export function attackArc(state: GameState, enemy: EnemyData): AttackArc {
  const dx = state.partyPos.x - enemy.x;
  const dy = state.partyPos.y - enemy.y;
  const dir: Direction = Math.abs(dx) >= Math.abs(dy)
    ? (dx >= 0 ? 1 : 3)
    : (dy >= 0 ? 2 : 0);
  if (dir === enemy.facing) return 'front';
  const opposite = ((enemy.facing + 2) % 4) as Direction;
  return dir === opposite ? 'rear' : 'side';
}

export function partyAttack(state: GameState, charIdx: number, events: GameEvent[]): void {
  const char = state.party[charIdx];
  if (!char || char.cooldown > 0) return;

  // Cooldown sweep per weapon; dims the icon until ready.
  char.cooldown = char.baseAtkCd * cooldownMultiplier(char);

  // TODO(implementation): target selection within reach by row (front: melee,
  // back: reach weapons); rune casting lives in runic.ts.
  const boss = state.enemies[0];
  if (!boss) return;

  const rng = nextRandom(state.seed);
  state.seed = rng.nextSeed;

  // Flanking-position scoring: the tower shield guards only the front arc;
  // side and rear arcs take the full 1.35x flank multiplier.
  const arc = attackArc(state, boss);
  let damage: number;
  if (arc === 'front' && boss.shieldedFront) {
    damage = 4; // tower shield deflection
  } else {
    damage = Math.round(12 * (arc === 'front' ? 1.0 : 1.35));
  }
  if (boss.weakFire && rng.value > 0.5) damage *= 2; // placeholder elemental check

  boss.hp = Math.max(0, boss.hp - damage);
  events.push({ type: 'SFX', cue: damage > 8 ? 'hit_heavy' : 'hit_light' });
  events.push({ type: 'LOG', message: `${char.name} strikes ${boss.name} for ${damage}.`, level: 'combat' });

  if (boss.hp <= boss.maxHp * 0.5 && !boss.summonedAdd) {
    summonBellWardenAdd(state, boss, events);
  }
  if (boss.hp <= 0) {
    events.push({ type: 'LOG', message: `${boss.name} collapses into scrap.`, level: 'combat' });
  }
}

/** The Bell-Warden rings its chime at 50% HP and summons 1 Skitterer. */
export function summonBellWardenAdd(state: GameState, boss: EnemyData, events: GameEvent[]): void {
  boss.summonedAdd = true;
  state.enemies.push({
    id: `add-${state.enemies.length}`,
    name: 'Mire Skitterer',
    x: 23, y: 6, w: 1, h: 1,
    hp: 28, maxHp: 28, armor: 0, dmg: 6, cd: 1.8,
    telegraph: 0.5, weakFire: true, shieldedFront: false, facing: 2
  });
  events.push({ type: 'SFX', cue: 'chime' });
  events.push({ type: 'LOG', message: 'The Bell-Warden tolls; a Mire Skitterer scuttles from the dark.', level: 'combat' });
}

/**
 * Enemy AI: deterministic BFS pathfinding toward the party, telegraphed
 * wind-up strikes, facing pivots, and footprint-aware adjacency for 2x2
 * enemies. Deterministic throughout: victim selection is the only PRNG draw,
 * locked at wind-up start so telegraphed strikes replay identically.
 */
const ENEMY_AGGRO_TILES = 8; // enemies activate within this Euclidean range
const ENEMY_MOVE_EVERY = 4;  // one step per 4 ticks (200 ms) keeps grid pacing readable

/** Any tile of the enemy's w×h footprint within Chebyshev 1 of the party tile. */
export function footprintAdjacent(state: GameState, enemy: EnemyData): boolean {
  for (let oy = 0; oy < enemy.h; oy++) {
    for (let ox = 0; ox < enemy.w; ox++) {
      const tx = enemy.x + ox;
      const ty = enemy.y + oy;
      if (Math.max(Math.abs(tx - state.partyPos.x), Math.abs(ty - state.partyPos.y)) <= 1) return true;
    }
  }
  return false;
}

/** Deterministic pivot: face the dominant axis toward the party tile. */
export function faceTowardParty(state: GameState, enemy: EnemyData): void {
  const dx = state.partyPos.x - enemy.x;
  const dy = state.partyPos.y - enemy.y;
  if (Math.abs(dx) >= Math.abs(dy)) enemy.facing = (dx >= 0 ? 1 : 3) as Direction;
  else enemy.facing = (dy >= 0 ? 2 : 0) as Direction;
}

export function tickEnemies(state: GameState, dt: number, events: GameEvent[]): void {
  state.nearDanger = false;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;
    enemy.cd = Math.max(0, enemy.cd - dt);

    const dist = Math.hypot(enemy.x - state.partyPos.x, enemy.y - state.partyPos.y);
    if (dist <= 4.5) state.nearDanger = true;

    // Pivot to face the party anywhere in aggro range (the Penitent's
    // 90-degree scans fall out of this for free).
    if (dist <= ENEMY_AGGRO_TILES) faceTowardParty(state, enemy);

    const adjacent = footprintAdjacent(state, enemy);

    // Wind-up in progress: tick the telegraph down, then strike or whiff.
    const windup = enemy.windupRemaining ?? 0;
    if (windup > 0) {
      const remaining = windup - dt;
      if (remaining > 0) {
        enemy.windupRemaining = remaining;
        continue;
      }
      enemy.windupRemaining = 0;
      if (!adjacent) {
        events.push({ type: 'LOG', message: `${enemy.name}'s swing finds empty air.`, level: 'combat' });
        enemy.cd = 1.0; // whiff recovery is shorter than a full cooldown
        continue;
      }
      const victim = state.party.find((c) => c.id === enemy.pendingVictimId) ?? state.party[0];
      if (victim) damageParty(state, victim.id, enemy.dmg, events);
      enemy.cd = 2.5;
      continue;
    }

    if (adjacent) {
      if (enemy.cd === 0) {
        // Begin the telegraph: 0.5s Skitterers, 0.6s Penitents, 0.8s Bell-Warden.
        const rng = nextRandom(state.seed);
        state.seed = rng.nextSeed;
        const victim = state.party[Math.floor(rng.value * state.party.length)] ?? state.party[0];
        enemy.pendingVictimId = victim?.id ?? null;
        enemy.windupRemaining = enemy.telegraph;
        events.push({ type: 'SFX', cue: 'windup' });
        events.push({ type: 'LOG', message: `${enemy.name} winds up a strike.`, level: 'combat' });
      }
      continue;
    }

    // In aggro range: take one deterministic BFS step toward the party.
    if (dist <= ENEMY_AGGRO_TILES && state.tick % ENEMY_MOVE_EVERY === 0) {
      const step = nextEnemyStep(state, enemy);
      if (step) {
        enemy.x += step.dx;
        enemy.y += step.dy;
      }
    }
  }
}

export function damageParty(state: GameState, charId: string, baseDamage: number, events: GameEvent[]): void {
  const char = state.party.find((c) => c.id === charId);
  if (!char) return;
  let damage = baseDamage;
  if (char.stance === 'shield' && char.row === 0) {
    damage = Math.floor(damage * 0.5); // Vanguard's Shield Wall: 50% frontal reduction
  }
  char.hp = Math.max(0, char.hp - damage);
  events.push({ type: 'PARTY_HIT', charId: char.id, damage });
  if (state.party.every((c) => c.hp <= 0)) {
    state.defeat = true;
    events.push({ type: 'DEFEAT' });
  }
}

export function pickPocketLoot(containerItems: ItemState[]): ItemState[] {
  return [...containerItems]; // TODO(implementation): loot transfer with weight checks.
}
