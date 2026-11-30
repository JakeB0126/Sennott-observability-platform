import { expect, it } from 'vitest';
import { segments } from './RoomCharts.jsx';
import { displayedSensor, readingState } from './FloorPlan.jsx';

it('breaks each metric independently across null measurements and missing quarter hours', () => {
  const readings = [
    ['00:00',69,40], ['00:15',null,41], ['00:30',70,42], ['01:15',71,43],
  ].map(([time, temperature, humidity]) => ({timestamp:'2025-01-01T'+time+':00Z', temperature, humidity}));
  expect(segments(readings,'temperature',15).map(line => line.map(p => p[1]))).toEqual([[69],[70],[71]]);
  expect(segments(readings,'humidity',15).map(line => line.map(p => p[1]))).toEqual([[40,41,42],[43]]);
});

it('keeps sensor identity and zero-valued temperatures without inferring a comfort band', () => {
  const room = {sensors:[{sensor_id:1,temperature:0,state:'stale'}, {sensor_id:2,temperature:99,state:'fresh'}]};
  expect(displayedSensor(room,2)).toBe(room.sensors[1]);
  expect(readingState(displayedSensor(room,1))).toBe('Stale');
  expect(readingState(displayedSensor(room,2))).toBe('Recorded');
  expect(readingState({temperature:null,state:'fresh'})).toBe('Unavailable');
});
