import { expect, it } from 'vitest';
import { priorities, snapshot } from '../mocks/priorities.js';
import { formatMeasurement, formatTime, freshnessLabels, readingLabels } from './formatReadings.js';

it('preserves missing readings and real zeros as different values', () => {
  expect(formatMeasurement(null, 'temperature')).toBe('—');
  expect(formatMeasurement(undefined, 'humidity')).toBe('—');
  expect(formatMeasurement(0, 'temperature')).toBe('0.0 °F');
  expect(formatMeasurement(0, 'humidity')).toBe('0% RH');
});
it('marks stale values as last known without asserting duration or a connection failure', () => {
  const record = priorities.find(r => r.sensorId === 'DEMO-06');
  expect(readingLabels(record)).toEqual({ primary: '75.6 °F (last)', secondary: '51% RH · not current' });
  expect(freshnessLabels(record, snapshot.asOf)).toEqual({ label: 'Stale · 52 min ago', context: '9:50 AM' });
  expect(record.duration.label).toBe('Unknown');
});
it('uses the fixed snapshot clock and explicit timezone, not the computer clock', () => {
  expect(freshnessLabels(priorities[0], snapshot.asOf).label).toBe('2 min ago');
  expect(formatTime('2026-10-22T14:40:00Z')).toBe('10:40 AM');
  expect(freshnessLabels(priorities[4], snapshot.asOf)).toEqual({ label: 'Timestamp unavailable', context: 'No reading received' });
});
