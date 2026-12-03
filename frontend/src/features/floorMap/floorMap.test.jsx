import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FloorExplorer } from './FloorExplorer.jsx';
import { enableDesktopDialog } from '../../test/desktopDialog.js';

afterEach(() => vi.unstubAllGlobals());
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

it('opens the linked sensor history and returns focus to its selected map room', async () => {
  enableDesktopDialog();
  window.history.replaceState({}, '', '/explore?room=6329&sensor=202');
  const first={sensor_id:100,temperature:79,humidity:40,state:'fresh',timestamp:'2026-12-02T17:00:00Z'};
  const selected={sensor_id:202,temperature:62,humidity:null,state:'stale',timestamp:'2026-12-01T11:00:00Z'};
  vi.stubGlobal('fetch',vi.fn(async () => ({ok:true,json:async()=>({
    rooms:[{room_id:'6329',sensors:[first,selected]}],unmapped_sensors:[],recent_readings:true,
  })})));
  render(<FloorExplorer/>);
  const drawer=screen.getByRole('dialog',{name:'Room 6329'});
  const selector=await within(drawer).findByLabelText('Sensor history');
  expect(selector).toHaveValue('202');
  expect(drawer).toHaveTextContent('62 °F');
  expect(drawer).toHaveTextContent('HumidityMissing');
  expect(drawer).toHaveTextContent('Last reading is stale');
  await userEvent.keyboard('{Escape}');
  const room=document.getElementById('shape-6329');
  await vi.waitFor(()=>expect(room).toHaveFocus());
  await userEvent.keyboard('{Enter}');
  expect(screen.getByLabelText('Sensor history')).toHaveValue('202');
});
