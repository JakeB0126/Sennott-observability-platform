import { expect, it } from 'vitest';
import { getDevScenario } from './scenarios.js';

it.each(['loading', 'error', 'empty', 'no-results'])('exposes %s only in development', scenario => {
  expect(getDevScenario(`?mockState=${scenario}`, true)).toBe(scenario);
  expect(getDevScenario(`?mockState=${scenario}`, false)).toBe('ready');
});
it('ignores unknown or absent scenario parameters', () => {
  expect(getDevScenario('?mockState=unknown', true)).toBe('ready');
  expect(getDevScenario('', true)).toBe('ready');
});
