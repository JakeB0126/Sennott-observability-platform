import { describe, expect, it } from 'vitest';
import { priorities } from '../../mocks/priorities.js';
import { defaultFilters, selectPriorities } from './prioritiesModel.js';

describe('review queue selection', () => {
  it('searches room and sensor case-insensitively, trimming whitespace', () => {
    expect(selectPriorities(priorities, { ...defaultFilters, search: '  dEmO-03  ' }).map(r => r.id)).toEqual(['example-c-temperature']);
    expect(selectPriorities(priorities, { ...defaultFilters, search: 'Example   room F' }).map(r => r.sensorId)).toEqual(['DEMO-06']);
  });
  it('intersects search, priority and issue type without changing the source', () => {
    const before = JSON.stringify(priorities);
    const result = selectPriorities(priorities, { search: 'example room', priority: 'review', type: 'humidity' });
    expect(result.map(r => r.sensorId)).toEqual(['DEMO-04']);
    expect(selectPriorities(priorities, { search: 'DEMO-02', priority: 'monitor', type: 'temperature' })).toEqual([]);
    expect(JSON.stringify(priorities)).toBe(before);
  });
  it('reverses supplied priority groups while preserving their fixture tie order', () => {
    expect(selectPriorities(priorities, defaultFilters, 'lowest-first').map(r => r.sensorId)).toEqual(['DEMO-06', 'DEMO-07', 'DEMO-03', 'DEMO-04', 'DEMO-05', 'DEMO-01', 'DEMO-02']);
    expect(selectPriorities(priorities, defaultFilters)).toEqual(priorities);
  });
  it('has unique stable fixture identities and distinct connection/freshness fields', () => {
    expect(new Set(priorities.map(r => r.id)).size).toBe(7);
    expect(priorities.find(r => r.sensorId === 'DEMO-06')).toMatchObject({ connectionStatus: 'Online', readingState: 'stale' });
    expect(priorities.find(r => r.sensorId === 'DEMO-05')).toMatchObject({ temperatureF: null, relativeHumidity: null, observedAt: null, readingState: 'missing' });
  });
});
