import { describe, expect, it } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../test/ResearchApp.jsx';
function show(query=''){window.history.replaceState({},'',`/explore${query}`);return render(<App/>);}
async function dailyReady(){await screen.findByRole('heading',{name:'Room 6104 · Typical temperature by hour'});}
async function seasonalReady(){await screen.findByRole('heading',{name:'Room 6104 · Available daily history'});}

describe('Explore UI',()=>{
 it('changes Daily metric/calendar, multi-selects, clears and resets real outputs',async()=>{
  const user=userEvent.setup();show();await dailyReady();
  await user.selectOptions(screen.getByLabelText('Measurement'),'relative_humidity_pct');
  await user.selectOptions(screen.getByLabelText('Calendar'),'calendar_regular');
  expect(screen.getByRole('heading',{name:'Room 6104 · Typical relative humidity by hour'})).toBeInTheDocument();expect(screen.getByText('Coverage · 34 of 47 dates retained')).toBeInTheDocument();
  await user.click(screen.getByText('6104 · ST 6104',{selector:'summary'}));
  await user.click(screen.getByRole('checkbox',{name:'6111 · Liu Office'}));
  expect(screen.getByRole('heading',{name:'Selected rooms · Typical relative humidity by hour'})).toBeInTheDocument();expect(screen.queryByText('▰ Middle 50% of daily values')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button',{name:'Clear selection'}));expect(screen.getByRole('heading',{name:'Select a sensor to begin'})).toBeInTheDocument();
  await user.click(screen.getByRole('button',{name:'Reset view'}));await dailyReady();
  await user.selectOptions(screen.getByLabelText('Historical period'),'repeat');expect(screen.getByText(/no replacement was selected/)).toBeInTheDocument();expect(screen.getByRole('heading',{name:'Select a sensor to begin'})).toBeInTheDocument();
 });
 it('switches all views, changes seasonal room/metric/mix and explains unavailable combinations',async()=>{
  const user=userEvent.setup();show();await dailyReady();await user.click(screen.getByRole('button',{name:'Across seasons',exact:true}));await seasonalReady();
  const table=screen.getByRole('table',{name:'Season estimates'});expect(table).toHaveTextContent('69.09');
  await user.selectOptions(screen.getByLabelText('Weekday / weekend mix'),'weekend');await waitFor(()=>expect(screen.getByRole('table',{name:'Season estimates'})).not.toHaveTextContent('69.09'));
  await user.click(screen.getByText('6104 · ST 6104',{selector:'summary'}));await user.click(screen.getByRole('button',{name:'Clear selection'}));await user.click(screen.getByRole('checkbox',{name:'6111 · Liu Office'}));expect(await screen.findByRole('heading',{name:'Room 6111 · Available daily history'})).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Measurement'),'relative_humidity_pct');await screen.findByText(/daily means in % RH/);expect(screen.getByRole('table',{name:'Season estimates'})).toHaveTextContent('% RH');
  expect(screen.getByRole('option',{name:'On · partial regional cache'})).toBeDisabled();expect(screen.getByRole('option',{name:'Four-season available history'})).toBeEnabled();
  await user.click(screen.getByRole('button',{name:'Thermal zones',exact:true}));await screen.findByRole('heading',{name:'Daily profiles on matched hours'});
  const zones=screen.getByRole('table',{name:'Zone membership and balanced means'});expect(within(zones).getAllByRole('row')).toHaveLength(7);
  await user.selectOptions(screen.getByLabelText('Display zones'),'Orange');expect(within(zones).getAllByRole('row')).toHaveLength(2);expect(screen.getByText('Orange has one mapped room')).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Comparison cohort'),'long32');expect(zones).toHaveTextContent('918');
  await user.selectOptions(screen.getByLabelText('Measurement'),'relative_humidity_pct');expect(zones).toHaveTextContent('% RH');
  await user.selectOptions(screen.getByLabelText('Minute basis'),'exact');expect(screen.getByText(/Minimum shared minutes/)).not.toBeVisible();
  await user.click(screen.getByRole('button',{name:'Reset view'}));expect(within(zones).getAllByRole('row')).toHaveLength(7);expect(zones).toHaveTextContent('68.67 °F');
 });
 it('preserves Priorities filters when navigating to Explore and back',async()=>{
  const user=userEvent.setup();window.history.replaceState({},'','/priorities');render(<App/>);await screen.findByText('Example room A');
  await user.type(screen.getByRole('searchbox'),'DEMO-03');await user.click(screen.getByRole('link',{name:'Explore',exact:true}));await dailyReady();
  expect(screen.getByRole('link',{name:'Explore',exact:true})).toHaveAttribute('aria-current','page');await user.click(screen.getByRole('link',{name:'Priorities',exact:true}));
  expect(screen.getByRole('searchbox')).toHaveValue('DEMO-03');expect(screen.getByRole('table')).toHaveTextContent('Example room C');expect(screen.getByRole('table')).not.toHaveTextContent('Example room A');expect(screen.getByRole('button',{name:/Review cool readings/})).toHaveAttribute('aria-disabled','true');
 });
 it('supports arrow-key chart values and real methodology disclosures',async()=>{
  const user=userEvent.setup();show();await dailyReady();
  const region=screen.getByRole('region',{name:'Daily profile chart'});const first=region.querySelector('[data-tip]');first.focus();await user.keyboard('{ArrowRight}');expect(document.activeElement).toHaveAttribute('data-tip',expect.stringContaining('01:00'));
  expect(screen.getByRole('status')).toHaveTextContent('68.83 °F');await user.click(screen.getByText('Coverage and calculation details'));expect(screen.getByText(/Saved means and 25th/)).toBeVisible();
 });
});
describe('Explore state fixtures',()=>{
 it('shows loading and error with retry',async()=>{
  const {unmount}=show('?exploreState=loading');expect(screen.getByRole('heading',{name:'Loading historical analysis…'})).toBeInTheDocument();unmount();
  const user=userEvent.setup();show('?exploreState=error');expect(await screen.findByRole('alert')).toHaveTextContent('not evidence');await user.click(screen.getByRole('button',{name:'Try again'}));await dailyReady();
 });
 it.each(['daily','seasonal','thermal'])('shows distinct empty and insufficient coverage for %s',async(view)=>{
  const app=show(`?view=${view}&exploreState=empty`);const empty={daily:'Select a sensor to begin',seasonal:'Select a seasonal sensor to begin',thermal:'No saved zone output'};await screen.findByRole('heading',{name:empty[view]});app.unmount();
  show(`?view=${view}&exploreState=insufficient`);const insufficient={daily:'Insufficient complete dates',seasonal:'Insufficient seasonal coverage',thermal:'Insufficient shared hours'};await screen.findByRole('heading',{name:insufficient[view]});if(view!=='seasonal')expect(screen.getByText(/Development test/)).toBeInTheDocument();
 });
});
