import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { enableDesktopDialog } from '../../test/desktopDialog.js';
import { FloorReplay } from './FloorReplay.jsx';

afterEach(()=>vi.unstubAllGlobals());

it('uses the period inventory for filters, separates unsupported checks, and preserves episode identity', async ()=>{
  const end='2026-12-02T23:00:00+00:00', first='2026-12-02T03:30:00+00:00';
  const sensor={room_id:'6127',sensor_id:34,present_from:'2025-11-07T12:00:00Z',quarters:96,
    presence_source:'First reliable stored reading',checks:{'Temperature outside bounds':{slots:96,evaluated:96}}};
  const event={id:'stable-event',severity:'High',room_id:'6127',sensor_id:34,rule:'Temperature outside bounds',first_slot:first,
    known_start:false,visible_start:first,visible_end:end,latest_slot:first,evidence_at:first,evidence_in_window:true,supported_slots:1,
    measured:79,low_f:63,high_f:77,has_gap:true};
  const fetch=vi.fn(async url=>{
    const start=new URL(url,'http://localhost').searchParams.get('start');
    const clipped=start.startsWith('2026-12-02T11:00');
    return {ok:true,json:async()=>({through_time:end,bounds_source:'Demo only',unresolved:[],
      sensors:clipped ? [sensor] : [sensor,{...sensor,sensor_id:16,room_id:'6107'}],
      episodes:[{...event,visible_start:clipped ? start : first}]})};
  });
  vi.stubGlobal('fetch',fetch);
  enableDesktopDialog();
  render(<FloorReplay/>);
  const table=await screen.findByRole('table',{name:'Historical episodes'});
  expect(table.querySelector('[data-episode-id]').dataset.episodeId).toBe('stable-event');
  expect(within(table).getAllByRole('columnheader').map(h=>h.textContent)).toEqual(['Issue','Room','Visible interval']);
  const opener = within(table).getByRole('button');
  opener.focus();
  await userEvent.keyboard('{Enter}');
  expect(screen.getByRole('dialog')).toHaveTextContent('Already in progress');
  await userEvent.keyboard('{Escape}');
  await vi.waitFor(()=>expect(opener).toHaveFocus());
  await userEvent.selectOptions(screen.getByLabelText('Room',{exact:true}),'6107');
  expect(screen.getByText('No episodes with matching evidence in this selection.')).toBeVisible();
  expect(within(screen.getByLabelText('Sensor',{exact:true})).queryByText('#34, Room 6127')).toBeNull();
  const input=screen.getByLabelText('Start',{exact:true});
  await userEvent.clear(input);
  await userEvent.type(input,'2026-12-02T06:00');
  await userEvent.click(screen.getByRole('button',{name:'Apply range'}));
  const next=await screen.findByRole('table',{name:'Historical episodes'});
  expect(next.querySelector('[data-episode-id]').dataset.episodeId).toBe('stable-event');
  expect(within(screen.getByLabelText('Room',{exact:true})).queryByText('6107')).toBeNull();
  await userEvent.click(screen.getByText(/Coverage and unsupported checks/));
  expect(screen.getByText('Sensor offline: Could not evaluate in this selection')).toBeVisible();
  expect(fetch.mock.calls.every(([url])=>url.startsWith('/api/replays/floor?'))).toBe(true);
});

it.each([false,true])('labels the source of archived Offline evidence (batch: %s)', async batch => {
  const poll = '2026-12-02T23:09:00Z';
  const sensor = {sensor_id:6,room_id:'6205',present_from:'2026-12-02T23:07:00Z',checks:{}};
  const episode = {id:'offline-6',sensor_id:6,room_id:'6205',severity:'Review',rule:'Sensor offline',
    first_slot:poll,evidence_at:poll,legacy_poll_bucket:batch ? '2026-12-02T23:00:00Z' : null,bucket_start:'2026-12-02T23:00:00Z',visible_start:poll,
    visible_end:'2026-12-02T23:10:00Z',known_start:true,supported_slots:1,evidence_in_window:true};
  const fetch = vi.fn(async url => {
    const end = new URL(url,'http://localhost').searchParams.get('end');
    return {ok:true,json:async()=>({through_time:'2026-12-03T01:00:00Z',sensors:[sensor],unresolved:[],
      episodes:Date.parse(end)>Date.parse(poll) ? [episode] : []})};
  });
  vi.stubGlobal('fetch',fetch);
  enableDesktopDialog();
  render(<FloorReplay/>);
  await screen.findByText('No episodes with matching evidence in this selection.');
  const end = screen.getByLabelText('End (exclusive)');
  await userEvent.clear(end);
  await userEvent.type(end,'2026-12-02T18:10');
  await userEvent.click(screen.getByRole('button',{name:'Apply range'}));
  const opener=await screen.findByRole('button',{name:/Sensor offline, Review/});
  await userEvent.click(opener);
  const drawer=screen.getByRole('dialog');
  expect(drawer).toHaveTextContent('explicitly reported Offline');
  expect(drawer).toHaveTextContent(batch ? 'Latest supporting evidence (batch completed)' : 'Latest supporting evidence (exact poll time)');
  expect(drawer).toHaveTextContent('6:09:00 PM EST');
  if (batch) expect(drawer).toHaveTextContent('individual device response time is unavailable');
  else expect(drawer).not.toHaveTextContent('batch completion');
});

it('keeps the same episode open when its visible interval moves into a gap', async () => {
  enableDesktopDialog();
  const id='16/deviation/2026-12-02T03:00:00Z';
  const base={id,room_id:'6107',sensor_id:16,rule:'Temperature deviation',severity:'Review',
    known_start:true,first_slot:'2026-12-02T03:00:00Z',measured:72,estimated:70.5,
    evidence_at:'2026-12-02T08:00:00Z',latest_slot:'2026-12-02T07:00:00Z',has_gap:true,recovery_slot:null};
  vi.stubGlobal('fetch',vi.fn(async url => {
    const params=new URL(url,'http://localhost').searchParams;
    const gap=params.get('end').startsWith('2026-12-02T10:00');
    return {ok:true,json:async()=>({through_time:'2026-12-03T01:00:00Z',bounds_source:'Demo only',unresolved:[],
      sensors:[{room_id:'6107',sensor_id:16,checks:{}}],episodes:[{...base,visible_start:gap ? params.get('start') : base.first_slot,
        visible_end:params.get('end'),supported_slots:gap ? 0 : 4,evidence_in_window:!gap}]})};
  }));
  render(<FloorReplay/>);
  const button=await screen.findByRole('button',{name:/Temperature deviation, Review/});
  await userEvent.click(button);
  for (const [label,value] of [['Start','2026-12-02T04:00'],['End (exclusive)','2026-12-02T05:00']]) {
    const field=screen.getByLabelText(label,{exact:true});
    await userEvent.clear(field); await userEvent.type(field,value);
  }
  await userEvent.click(screen.getByRole('button',{name:'Apply range'}));
  const panel=screen.getByRole('dialog');
  expect(await within(panel).findByText(/No supporting evidence in this window/)).toBeVisible();
  expect(panel).toHaveTextContent('Known onsetDec 1, 2026, 10:00:00 PM EST');
  expect(panel).toHaveTextContent('Visible intervalDec 2, 2026, 4:00 AM EST to 5:00 AM EST');
  expect(panel).toHaveTextContent('Gap in evidence');
  expect(panel).toHaveTextContent('Recovery unverified');
  await userEvent.keyboard('{Escape}');
  const disclosure=screen.getByText(/Unresolved earlier episodes with no evidence/);
  await vi.waitFor(()=>expect(disclosure).toHaveFocus());
  await userEvent.click(disclosure);
  expect(screen.getByRole('table',{name:'Earlier episodes'}).querySelector('tbody tr')).toHaveAttribute('data-episode-id',id);
});
