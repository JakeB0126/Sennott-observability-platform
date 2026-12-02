import { afterEach, expect, it, vi } from 'vitest';
import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../app/App.jsx';
import { useLiveRefresh } from './useRead.js';
import { instants } from './pittsburghTime.js';

afterEach(() => vi.unstubAllGlobals());

it('shows an archive-only state after a service error and retry', async () => {
  window.history.replaceState({}, '', '/priorities');
  const fetch = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({
    ok: true, json: async () => ({ as_of: '2026-01-01T12:15:00Z',
      review_queue: { live_monitoring: false, issues: [] } }),
  });
  vi.stubGlobal('fetch', fetch);
  render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Readings unavailable');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Live monitoring unavailable')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/floor/latest', '/api/floor/latest']);
});

it('filters only backend issues by type and room', async () => {
  window.history.replaceState({}, '', '/priorities');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok:true, json: async () => ({
    as_of:'2026-01-01T12:15:00Z', review_queue:{live_monitoring:true,issues:[
      {sensor_id:1,sensor_name:'Test A',room_id:'6000',type:'availability',issue:'Not reporting',last_reading:null},
      {sensor_id:2,sensor_name:'Test B',room_id:'6001',type:'connectivity',issue:'Sensor reported offline',last_reading:null},
    ]},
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
  window.history.replaceState({}, '', '/priorities/replay');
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
