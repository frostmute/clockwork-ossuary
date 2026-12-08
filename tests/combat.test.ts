import { describe, expect, it } from 'vitest';
import { attackArc, cooldownMultiplier, encumbranceTier, partyAttack } from '../src/core/combat';
import { createInitialWorld } from '../src/core/mapParser';
import { stepSimulation } from '../src/core/simulation';
import floor1 from '../src/data/floor1.json';

function freshWorld() {
  return createInitialWorld(floor1 as never, 1337);
}

describe('combat', () => {
  it('keeps Nimble cooldowns at 1.0x at or under 14 kg', () => {
    const state = freshWorld();
    const vanguard = state.party[0]!;
    expect(encumbranceTier(vanguard)).toBe('Nimble');
    expect(cooldownMultiplier(vanguard)).toBe(1.0);
  });

  it('scales cooldowns to 1.25x (Burdened) above 14 kg', () => {
    const state = freshWorld();
    const vanguard = state.party[0]!;
    vanguard.inventory.push(
      { invId: 10, name: 'Heavy Bronze Gear', kg: 8.0 },
      { invId: 11, name: 'Heavy Iron Ingot', kg: 5.0 }
    );
    expect(encumbranceTier(vanguard)).toBe('Burdened');
    expect(cooldownMultiplier(vanguard)).toBe(1.25);
  });

  it('deflects frontal attacks on the tower shield but scores flank arcs fully', () => {
    const state = freshWorld();
    const penitent = state.enemies.find((e) => e.id === 'e2')!;
    // Party in the Penitent's front arc (it faces south, party south of it).
    state.partyPos = { x: 11, y: 15 };
    penitent.facing = 2;
    partyAttack(state, 0, []);
    expect(penitent.maxHp - penitent.hp).toBe(4);
    // Pivot the Penitent away: the same position is now its rear arc.
    state.party[0]!.cooldown = 0;
    penitent.facing = 0;
    partyAttack(state, 0, []);
    expect(penitent.maxHp - penitent.hp).toBe(4 + Math.round(12 * 1.35));
    expect(attackArc(state, penitent)).toBe('rear');
  });

  it('telegraphs wind-up strikes before they land', () => {
    const state = freshWorld();
    const e1 = state.enemies.find((e) => e.id === 'e1')!;
    state.partyPos = { x: 4, y: 18 }; // adjacent (south) of e1 (4,17)
    e1.cd = 0;
    const totalHp = () => state.party.reduce((sum, c) => sum + c.hp, 0);
    const hpBefore = totalHp();
    const events = stepSimulation(state, 0.05);
    expect(e1.windupRemaining).toBe(e1.telegraph); // 0.5s telegraph, no damage yet
    expect(events.some((ev) => ev.type === 'SFX' && ev.cue === 'windup')).toBe(true);
    expect(totalHp()).toBe(hpBefore);
    for (let i = 0; i < 9; i++) stepSimulation(state, 0.05);
    expect(totalHp()).toBe(hpBefore);
    stepSimulation(state, 0.05); // The tenth tick lands.
    expect(totalHp()).toBeLessThan(hpBefore);
    expect(e1.cd).toBe(2.5); // full cooldown after a connected strike
  });

  it('treats any 2x2 footprint tile as adjacent for the Bell-Warden', () => {
    const state = freshWorld();
    const boss = state.enemies[0]!;
    state.partyPos = { x: 19, y: 7 }; // two tiles south of the top-left corner
    boss.cd = 0;
    boss.windupRemaining = 0;
    stepSimulation(state, 0.05);
    expect(boss.windupRemaining).toBe(boss.telegraph); // 0.8s toll via footprint tile (19,6)
    expect(boss.x).toBe(19); // it strikes from position instead of stepping
  });

  it('pivots enemies to face the party while in aggro range', () => {
    const state = freshWorld();
    const e2 = state.enemies.find((e) => e.id === 'e2')!;
    state.partyPos = { x: 11, y: 12 }; // north of e2 (11,14)
    stepSimulation(state, 0.05);
    expect(e2.facing).toBe(0); // was 2 (south) in floor1.json
  });

  it('summons a Mire Skitterer when the Bell-Warden drops to 50% HP', () => {
    const state = freshWorld();
    const boss = state.enemies[0]!;
    state.partyPos = { x: 19, y: 7 };
    boss.hp = 90;
    const countBefore = state.enemies.length;
    partyAttack(state, 0, []);
    expect(boss.summonedAdd).toBe(true);
    expect(state.enemies.length).toBe(countBefore + 1);
    expect(state.enemies[countBefore]?.name).toBe('Mire Skitterer');
    expect(state.enemies[countBefore]?.x).toBe(23);
    expect(state.enemies[countBefore]?.y).toBe(6);
  });
});
