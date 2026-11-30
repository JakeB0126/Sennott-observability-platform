import {describe,it,expect} from 'vitest';
import {render,screen,within,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import {App} from '../../test/ResearchApp.jsx';
const ready={weekly:/Temperature by weekday and hour/,weekend:'Temperature · Weekdays versus weekends',working:'6104 · ST 6104 · Temperature',repeatability:'Daily swing · Temperature',outdoor:'Daily temperature through the period',seasonal:'Room 6104 · Available daily history',thermal:'Daily profiles on matched hours'};
function show(view,suffix=''){window.history.replaceState({},'',`/explore?view=${view}${suffix}`);return render(<App/>);}
async function loaded(view){await screen.findByRole('heading',{name:ready[view]});}
describe('migration controls',()=>{
 it('updates Weekly values, calendar, metric and selected room',async()=>{
  const user=userEvent.setup();show('weekly');await loaded('weekly');
  await user.click(screen.getByText('6104 · ST 6104',{selector:'summary'}));await user.click(screen.getByRole('button',{name:'Next sensor'}));expect(screen.getByText('6111 · Liu Office',{selector:'summary'})).toBeInTheDocument();await user.click(screen.getByRole('button',{name:'Previous sensor'}));await user.keyboard('{Escape}');expect(screen.getByText('6104 · ST 6104',{selector:'summary'})).toHaveFocus();expect(screen.getByRole('heading',{name:/6104.*Temperature by weekday/})).toBeInTheDocument();
  const before=screen.getByRole('region',{name:/weekly heatmap/}).innerHTML;
  await user.selectOptions(screen.getByLabelText('Color shows'),'deviation');expect(screen.getByRole('region',{name:/weekly heatmap/}).innerHTML).not.toBe(before);expect(screen.getByText(/Difference from 69.10/)).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Calendar'),'calendar_regular');expect(screen.getByText(/Difference from 69.25/)).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Measurement'),'relative_humidity_pct');expect(screen.getByRole('heading',{name:/Relative humidity by weekday/})).toBeInTheDocument();
  await user.click(screen.getByText('6104 · ST 6104',{selector:'summary'}));await user.click(screen.getByRole('checkbox',{name:'6111 · Liu Office'}));expect(screen.getAllByRole('region',{name:/weekly heatmap/})).toHaveLength(2);
  await user.click(screen.getByRole('button',{name:'Reset view'}));expect(screen.getAllByRole('region',{name:/weekly heatmap/})).toHaveLength(1);
 });
 it('changes matched comparisons and repeatability effects',async()=>{
  const user=userEvent.setup();show('weekend');await loaded('weekend');expect(screen.getByRole('table',{name:'Weekday weekend effects'})).toHaveTextContent('0.19');
  await user.selectOptions(screen.getByLabelText('Calendar'),'calendar_regular');expect(screen.getByRole('table',{name:'Weekday weekend effects'})).toHaveTextContent('0.21');
  await user.click(screen.getByRole('button',{name:'Working hours / off-hours'}));await loaded('working');expect(screen.getByRole('table',{name:/working hours/})).toHaveTextContent('69.35');
  await user.selectOptions(screen.getByLabelText('Calendar'),'calendar_regular');expect(screen.getByRole('table',{name:/working hours/})).toHaveTextContent('69.49');
  await user.click(screen.getByRole('button',{name:'Repeatability',exact:true}));await loaded('repeatability');const svg=screen.getByRole('region',{name:'Cross-period repeatability scatter'}).innerHTML;
  await user.selectOptions(screen.getByLabelText('Compare'),'working_minus_outside');expect(screen.getByRole('region',{name:'Cross-period repeatability scatter'}).innerHTML).not.toBe(svg);expect(within(screen.getByRole('table',{name:'Repeatability values'})).getAllByRole('row')).toHaveLength(9);
 });
 it('zooms outdoor history without changing full-period table and supports period changes',async()=>{
  const user=userEvent.setup();show('outdoor');await loaded('outdoor');const table=screen.getByRole('table',{name:'Indoor outdoor matched sample'}).textContent;
  await user.selectOptions(screen.getByLabelText('Time detail'),'hourly');await screen.findByRole('heading',{name:'One week in hourly detail'});expect(screen.getByRole('table',{name:'Indoor outdoor matched sample'}).textContent).toBe(table);
  const plot=screen.getByRole('region',{name:'Indoor outdoor temperature timeline'}).innerHTML;await user.selectOptions(screen.getByLabelText('Weekly window'),'2');expect(screen.getByRole('region',{name:'Indoor outdoor temperature timeline'}).innerHTML).not.toBe(plot);
  await user.selectOptions(screen.getByLabelText('Historical period'),'repeat');expect(await screen.findByRole('heading',{name:'Select a sensor for the outdoor comparison'})).toBeInTheDocument();expect(screen.getByText(/no replacement was selected/)).toBeInTheDocument();
 });
 it('makes distributions, peers, matrix and sensitivities functional',async()=>{
  const user=userEvent.setup();show('thermal');await loaded('thermal');
  await user.selectOptions(screen.getByLabelText('Zone evidence'),'distributions');expect(screen.getByRole('region',{name:'Thermal condition distributions'})).toHaveTextContent('Room distributions');
  await user.selectOptions(screen.getByLabelText('Distribution detail'),'sensor');expect(screen.getByRole('region',{name:'Thermal condition distributions'})).toHaveTextContent('Sensor distributions');
  await user.selectOptions(screen.getByLabelText('Zone evidence'),'peers');await user.selectOptions(screen.getByLabelText('Display zones'),'Orange');expect(screen.getByText(/Within-zone comparison is unavailable/)).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Zone evidence'),'between');expect(screen.getByRole('region',{name:'Between-zone difference matrix'})).toHaveTextContent('Blue minus Orange: -1.54 °F');
  await user.selectOptions(screen.getByLabelText('Zone evidence'),'sensitivity');expect(screen.getByRole('table',{name:'Same-hour membership sensitivity'})).toHaveTextContent('0.294');
 });
 it('uses full seasonal coverage, distributions, cohort presets and four-season evidence',async()=>{
  const user=userEvent.setup();show('seasonal');await loaded('seasonal');
  await user.selectOptions(screen.getByLabelText('Seasonal evidence'),'distributions');expect(screen.getByRole('region',{name:/seasonal distribution/})).toHaveTextContent('equal-month estimate: 69.75 °F');
  await user.click(screen.getByRole('button',{name:'Use verified 5-room cohort'}));await waitFor(()=>expect(screen.getAllByRole('region',{name:/seasonal distribution/})).toHaveLength(5));
  await user.selectOptions(screen.getByLabelText('Seasonal evidence'),'sensitivity');expect(screen.getByRole('table',{name:'Identical-date flatline sensitivity'})).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Comparison'),'four_seasons');await waitFor(()=>expect(screen.getByRole('button',{name:'Use verified 0-room cohort'})).toBeDisabled());
  await user.selectOptions(screen.getByLabelText('Seasonal evidence'),'overview');await screen.findByRole('table',{name:'Season estimates'});expect(screen.getByRole('table',{name:'Season estimates'})).toHaveTextContent('Withheld');
  await user.click(screen.getByText('5 selected sensors',{selector:'summary'}));expect(screen.getAllByRole('checkbox')).toHaveLength(11);for(const box of screen.getAllByRole('checkbox'))expect(box).toBeEnabled();
 });
});
describe('expanded evidence states and accessibility structure',()=>{
 it.each(['weekly','weekend','working','repeatability','outdoor'])('withholds missing %s outputs and supports recovery',async view=>{
  const app=show(view,'&exploreState=insufficient');await screen.findByRole('heading',{name:view==='outdoor'?'No complete matching dates':'Insufficient comparison support'});expect(screen.queryByRole('img')).not.toBeInTheDocument();app.unmount();
  show(view,'&exploreState=empty');await screen.findByRole('heading',{name:view==='outdoor'?'Select a sensor for the outdoor comparison':'Select a sensor to begin'});
 });
 it.each(['weekly','weekend','working','repeatability','outdoor','seasonal','thermal'])('%s has accessible labels and document structure',async view=>{
  const {container}=show(view);await loaded(view);
  const result=await axe.run(container,{rules:{'color-contrast':{enabled:false}}});expect(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.failureSummary)}))).toEqual([]);
 });
});
