import { afterEach, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../app/App.jsx';
import { useLiveRefresh } from './useRead.js';
import { enableDesktopDialog } from '../../test/desktopDialog.js';
import { instants } from './pittsburghTime.js';

afterEach(() => vi.unstubAllGlobals());

it('offers historical replay even when live evaluation has not started', async () => {
  window.history.replaceState({}, '', '/priorities');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok: true, json: async () => ({
    live_monitoring: false, issues: [], replay_demo_enabled: true,
  })}));
  render(<App />);
  expect(await screen.findByRole('link', {name: 'Open historical replay'})).toHaveAttribute('href', '/priorities/replay');
  expect(screen.getByText('Live monitoring unavailable')).toBeInTheDocument();
});

it('shows an archive-only state after a service error and retry', async () => {
  window.history.replaceState({}, '', '/priorities');
  const fetch = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({
    ok: true, json: async () => ({ as_of: '2026-01-01T12:15:00Z',
      live_monitoring: false, issues: [] }),
  });
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Readings unavailable');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Live monitoring unavailable')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/priorities/live', '/api/priorities/live']);
});

it('filters only backend issues by type and room', async () => {
  window.history.replaceState({}, '', '/priorities');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok:true, json: async () => ({
    as_of:'2026-01-01T12:15:00Z', live_monitoring:true,issues:[
      {sensor_id:1,sensor_name:'Test A',room_id:'6000',type:'availability',issue:'Not reporting',last_reading:null},
      {sensor_id:2,sensor_name:'Test B',room_id:'6001',type:'connectivity',issue:'Sensor reported offline',last_reading:null},
    ],
  })}));
  render(<App />);
  const table = await screen.findByRole('table');
  await userEvent.selectOptions(screen.getByLabelText('Issue type'), 'availability');
  expect(within(table).getAllByRole('row')).toHaveLength(2);
  expect(table).toHaveTextContent('Not reporting');
  await userEvent.type(screen.getByRole('searchbox'), '6001');
  expect(screen.getByText('No issues match these filters.')).toBeInTheDocument();
});

it('validates skipped and repeated Pittsburgh times independently of browser zone', () => {
  expect(instants('2026-03-08T02:15')).toEqual([]);
  expect(instants('2026-11-01T01:15')).toEqual(['2026-11-01T05:15:00.000Z','2026-11-01T06:15:00.000Z']);
});

it('refreshes a live view after each collection boundary and stops in historical mode', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-01T18:14:30Z'));
  const view = renderHook(({ live }) => useLiveRefresh(live), { initialProps: { live: true } });
  try {
    act(() => vi.advanceTimersByTime(89_999));
    expect(view.result.current[0]).toBe(0);
    act(() => vi.advanceTimersByTime(1));
    expect(view.result.current[0]).toBe(1);
    act(() => vi.advanceTimersByTime(15 * 60_000));
    expect(view.result.current[0]).toBe(2);
    view.rerender({ live: false });
    act(() => vi.advanceTimersByTime(15 * 60_000));
    expect(view.result.current[0]).toBe(2);
  } finally {
    view.unmount();
    vi.useRealTimers();
  }
});

it('keeps replay separate from live and renders one row per historical episode', async () => {
  window.history.replaceState({}, '', '/priorities/replay/6107');
  const replay = {
    rule: {threshold_f:1.271}, coverage:{matched:529,hours:672,missing_target:143},
    demo_bounds_f:[63,77], events:[{id:'test-event', type:'residual', severity:'Review',
      start:'2026-02-01T17:00:00Z', end:'2026-02-01T19:00:00Z',duration_minutes:120,
      evidence:{measured_f:63.635,estimated_f:65.318,residual_f:-1.683}}],
  };
  const fetch = vi.fn().mockResolvedValue({ok:true,json:async () => replay});
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  const table = await screen.findByRole('table',{name:'Unusual for this room'});
  expect(within(table).getAllByRole('row')).toHaveLength(2);
  expect(table).toHaveTextContent('2 h');
  expect(table).toHaveTextContent('-1.68°F difference');
  expect(screen.getByText(/529 of 672/)).toBeVisible();
  expect(screen.getByRole('link',{name:'Return to live Priorities'})).toHaveAttribute('href','/priorities');
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/replays/6107-winter']);
});


it('shows High evidence, retained gaps and unsupported checks separately', async () => {
  window.history.replaceState({}, '', '/priorities');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok:true,json:async () => ({
    as_of:'2026-12-02T18:00:00Z',live_monitoring:true,test_settings:true,evaluator_stale:true,
    bounds_status:'LOCAL TEST SETTINGS',issues:[{id:10,sensor_id:1,sensor_name:'Board door',room_id:'6329',
      issue:'Temperature outside bounds',severity:'High',type:'temperature',reason:'Measured 80°F; range 63–77°F.',
      evidence_gap:true,last_reading:'2026-12-02T17:00:00Z'}],
    checks:[{sensor_id:1,room_id:'6329',sensor_name:'Board door',deviation:'Unsupported room/sensor model',
      expectation:'Observed in a live cycle',connectivity:'No recent explicit collector status'}],
    unresolved_mappings:[{sensor_id:2,sensor_name:'6401/6403 pair',mapping_status:'provisional_location_set'}],excluded_floor5:[],
  })}));
  render(<App />);
  expect(await screen.findByRole('table',{name:'Review queue'})).toHaveTextContent('High');
  expect(screen.getByText(/Current evidence is missing/)).toBeVisible();
  expect(screen.getByText(/Evaluation is stale/)).toBeVisible();
  await userEvent.click(screen.getByText('Inspect every mapped sensor and check'));
  expect(screen.getByRole('table',{name:'Rule coverage'})).toHaveTextContent('Unsupported room/sensor model');
  await userEvent.click(screen.getByText('Inspect unresolved mappings (1)'));
  expect(screen.getByRole('table',{name:'Unresolved mappings'})).toHaveTextContent('6401/6403 pair');
});

it('keeps the selected episode across refresh and labels its disappearance without switching devices', async () => {
  enableDesktopDialog();
  const issue = {id:21, sensor_id:36, room_id:'6129', issue:'Sensor offline',severity:'Review',type:'connectivity',
    sensor_name:'Test device', evidence_at:'2026-03-12T00:15:05Z', opened_at:'2026-03-11T20:00:00Z'};
  const replacement = {...issue, id:22, sensor_id:40, sensor_name:'Other device'};
  let report = {live_monitoring:true,issues:[issue, replacement],as_of:issue.evidence_at};
  vi.stubGlobal('fetch',vi.fn(async () => ({ok:true,json:async()=>report})));
  render(<App/>);
  const trigger = await screen.findByRole('button',{name:/Sensor offline, Review, Room 6129, Sensor 36/});
  expect(trigger.closest('tr')).toHaveTextContent('Mar 11, 2026, 8:15 p.m.');
  await userEvent.type(screen.getByRole('searchbox'),'6129');
  trigger.focus();
  await userEvent.keyboard('{Enter}');
  const panel = screen.getByRole('dialog',{name:'Sensor offline'});
  expect(panel).toHaveTextContent('Test device');
  expect(within(panel).getByRole('link')).toHaveAttribute('href','/explore?room=6129&sensor=36');
  await userEvent.keyboard('{Escape}');
  await vi.waitFor(() => expect(trigger).toHaveFocus());
  expect(screen.getByRole('searchbox')).toHaveValue('6129');
  await userEvent.click(trigger);
  report = {...report,evaluator_stale:true,issues:[replacement,issue]};
  await userEvent.click(screen.getByRole('button',{name:'Refresh'}));
  expect(await within(screen.getByRole('dialog')).findByText(/Evidence may be stale/)).toBeVisible();
  expect(screen.getByRole('dialog')).toHaveTextContent('Test device');
  report = {...report,issues:[replacement]};
  await userEvent.click(screen.getByRole('button',{name:'Refresh'}));
  expect(await within(screen.getByRole('dialog')).findByText(/no longer in the active queue/)).toBeVisible();
  expect(screen.getByRole('dialog')).not.toHaveTextContent('Other device');
});

it('summarizes bounds in both directions and combines the matching reading and evidence timestamps', async () => {
  enableDesktopDialog();
  const timestamp = '2026-12-03T01:15:00Z';
  const base = {room_id:'6329',evidence_at:timestamp,last_reading:timestamp,opened_at:timestamp};
  const high = { ...base, id:1, issue:'Temperature outside bounds',severity:'High',type:'temperature',
    temperature_f:80,reason:'Measured 80.00°F; range 63–77°F (fixture).',sensor_id:1 };
  const low = {...high, id:2,sensor_id:2,temperature_f:61.5};
  const absent = {...base,id:3,issue:'Not reporting',type:'availability',severity:'Review',sensor_id:3};
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({live_monitoring:true,issues:[absent,high,low]})})));
  render(<App/>);
  const table = await screen.findByRole('table',{name:'Review queue'});
  expect(within(table).getAllByRole('columnheader').map(c=>c.textContent)).toEqual(['Issue','Room','Latest evidence']);
  expect(within(table).getAllByRole('row')[1]).toHaveTextContent('High');
  for (const [sensor,departure] of [[1,'3°F above the upper limit'],[2,'1.5°F below the lower limit']]) {
    await userEvent.click(within(table).getByRole('button',{name:new RegExp('Sensor '+sensor+'$')}));
    const panel=screen.getByRole('dialog');
    expect(panel).toHaveTextContent(departure);
    expect(panel).toHaveTextContent('Latest evidence and last valid reading');
    await userEvent.keyboard('{Escape}');
  }
});

it('retains the filtered queue on refresh failure without presenting the previous poll as current', async () => {
  const issue={id:1,issue:'Sensor offline',room_id:'6129',sensor_id:36,type:'connectivity',severity:'Review',
    evidence_at:'2026-12-02T23:45:00Z'};
  const report={live_monitoring:true,issues:[issue],as_of:issue.evidence_at};
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce({ok:true,json:async()=>report}).mockResolvedValueOnce({ok:false}));
  render(<App/>);
  const table=await screen.findByRole('table',{name:'Review queue'});
  await userEvent.type(screen.getByRole('searchbox'),'6129');
  await userEvent.click(screen.getByRole('button',{name:'Refresh'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Refresh failed');
  expect(table).toHaveTextContent('Evidence may be stale');
  expect(table).not.toHaveTextContent('Confirmed at');
  expect(screen.getByRole('searchbox')).toHaveValue('6129');
});
