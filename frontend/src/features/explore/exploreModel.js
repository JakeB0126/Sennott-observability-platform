export const views = [
  { id: 'daily', label: 'Daily patterns', description: 'A typical daily pattern across complete dates, not the readings of one particular day.' },
  { id: 'weekly', label: 'Weekly patterns', description: 'Compare weekdays and clock hours using supported dates.' },
  { id: 'weekend', label: 'Weekday versus weekend', description: 'Compare the same clock hours within matching calendar weeks.' },
  { id: 'working', label: 'Working hours / off-hours', description: 'Compare assumed working hours with the rest of the same weekdays.' },
  { id: 'repeatability', label: 'Repeatability', description: 'Check whether the same sensors show similar effects in two supported periods.' },
  { id: 'outdoor', label: 'Indoor versus outdoor', description: 'Compare room temperatures with cached regional weather on matching dates.' },
  { id: 'seasonal', label: 'Across seasons', description: 'Compare supported season-year periods for the same room, with gaps left visible.' },
  { id: 'thermal', label: 'Thermal zones', description: 'Compare mapped zones on the same hours, with each room given equal weight.' },
];
export const dailyPreset = { selected: ['H5100_7448-ST_6104'], period: 'primary', metric: 'temperature_f', calendar: 'main' };
export const metricOptions = [{ value: 'temperature_f', label: 'Temperature · °F' }, { value: 'relative_humidity_pct', label: 'Relative humidity · % RH' }];
export const periods = [{ value: 'primary', label: 'Mar 1–Apr 16, 2025' }, { value: 'repeat', label: 'Feb 20–Apr 6, 2026' }];
export const seriesColors = ['#0a625a', '#86470b', '#7258a0', '#247caf', '#a43e67', '#6c7731', '#865d4c', '#4c6892', '#267452', '#9b6600', '#77386c', '#587780', '#b44333', '#476bb0', '#64763a', '#8c5695', '#316167', '#886046', '#608362', '#bd6555', '#5b79a3', '#8a7349', '#387b7e', '#905870', '#4f7859', '#817055'];
export function dailySeries(data, selection) {
  return selection.selected.filter(id => data.cohorts[selection.period].includes(id)).map(id => {
    const source = data.series[selection.period][selection.calendar][id];
    const record = { ...source, support: source.support ?? data.methodsSupport[selection.period][selection.calendar][id].daily };
    return { id, name: data.sensors[id].name, color: seriesColors[Object.keys(data.sensors).indexOf(id) % seriesColors.length], values: (record.metrics[selection.metric].daily ?? record.metrics[selection.metric]).mean, q25: (record.metrics[selection.metric].daily ?? record.metrics[selection.metric]).q25, q75: (record.metrics[selection.metric].daily ?? record.metrics[selection.metric]).q75, support: `${record.days} complete dates`, record };
  });
}
export function devExploreState(search, development = import.meta.env.DEV) {
  const state = new URLSearchParams(search).get('exploreState');
  return development && ['loading', 'error', 'empty', 'insufficient'].includes(state) ? state : 'ready';
}
export function initialView() {
  const view = new URLSearchParams(window.location.search).get('view');
  return views.some(v => v.id === view && !v.planned) ? view : 'daily';
}
