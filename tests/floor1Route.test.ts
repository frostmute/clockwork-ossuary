import { expect, it } from 'vitest';
import { playFloor1 } from './support/floor1Route';

it('plays Floor 1 from spawn to a single descent using normal actions', () => {
  const route = playFloor1();
  expect(route.spawn).toEqual({ x: 15, y: 28 });
  expect(route.wallBlocked).toEqual(route.spawn);
  expect(route.keyGateBlocked).toEqual({ x: 5, y: 16 });
  expect(route.afterB).toEqual({ a: false, b: true, gate: false, victory: false });
  expect(route.finalGateBlocked).toEqual({ x: 23, y: 4 });
  expect(route.afterBoth).toEqual({ a: true, b: true, gate: true, victory: false });
  expect(route.state.props['6,9']?.open).toBe(true);
  expect(route.state.props['3,7']?.pressed).toBe(true);
  expect(route.state.props['10,7']?.pressed).toBe(true);
  expect(route.state.partyPos).toEqual({ x: 23, y: 2 });
  expect(route.state.victory).toBe(true);
  expect(route.state.defeat).toBe(false);
  expect(route.events.filter((event) => event.type === 'VICTORY')).toHaveLength(1);
  expect(route.events.some((event) => event.type === 'SFX' && event.cue === 'windup')).toBe(true);
  expect(route.events.some((event) => event.type === 'LOG' && event.message.includes('strikes Mire Skitterer'))).toBe(true);
  expect(route.events.some((event) => event.type === 'LOG' && event.message === 'Too far to interact.')).toBe(true);
});
