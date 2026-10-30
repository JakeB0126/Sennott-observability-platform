import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { StatePanel } from '../../components/ui/StatePanel.jsx';
import { OutdoorView } from './OutdoorView.jsx';
import { PatternView } from './PatternView.jsx';
import { loadPatterns } from './patternLoader.js';
import { DailyView } from './DailyView.jsx';
import { SeasonalView } from './SeasonalView.jsx';
import { ThermalView } from './ThermalView.jsx';
import { views, initialView, devExploreState } from './exploreModel.js';
import styles from './Explore.module.css';

function AnalysisContent({ view }) {
  const [scenario, setScenario] = useState(() => devExploreState(window.location.search));
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const load = view === 'thermal' ? import('../../data/explore/thermal.json').then(m => m.default)
      : view === 'seasonal' ? import('../../data/explore/seasonal/catalog.json').then(m => ({ catalog: m.default }))
      : loadPatterns();
    load.then(value => { if (active) setData(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [view, attempt]);
  if (failed || scenario === 'error') return <StatePanel role="alert" title="Historical analysis could not be loaded" description="The local saved output is unavailable. This is not evidence that conditions were normal."><Button onClick={() => { setFailed(false); setScenario('ready'); setAttempt(v => v + 1); }}>Try again</Button></StatePanel>;
  if (!data || scenario === 'loading') return <StatePanel title="Loading historical analysis…" description="Loading saved report outputs. No live readings are requested." />;
  if (view === 'seasonal') return <SeasonalView data={data} forcedState={scenario} />;
  if (view === 'thermal') return <ThermalView data={data} forcedState={scenario} />;
  if (view === 'outdoor') return <OutdoorView data={data} forcedState={scenario} />;
  if (['weekly','weekend','working','repeatability'].includes(view)) return <PatternView data={data} view={view} forcedState={scenario} />;
  return <DailyView data={data} forcedState={scenario} />;
}
export function ExplorePage() {
  const [view, setView] = useState(initialView);
  const current = views.find(item => item.id === view);
  function choose(id) {
    setView(id);
    const url = new URL(window.location.href); url.searchParams.set('view', id); window.history.replaceState({}, '', url);
  }
  return <div className={styles.page}>
    <div className={styles.heading}><div><h1>Explore</h1><p>Understand patterns over time and compare rooms using the history available.</p></div><div className={styles.source}><p>Historical exports</p><small>Saved analysis · no live connection</small></div></div>
    <aside className={styles.banner}><strong>Historical one-minute exports · dates and coverage vary by analysis</strong><p>The planned 10-minute pipeline builds future history. Database coverage is not assumed; existing gaps remain unfilled.</p></aside>
    <div className={styles.workspace}><nav className={styles.analysisNav} aria-label="Analysis view"><p>ANALYSIS VIEW</p>{views.map(item => <button key={item.id} type="button" onClick={() => choose(item.id)} disabled={item.planned} aria-current={view === item.id ? 'page' : undefined}>{item.label}{item.planned && <span>Planned</span>}</button>)}<small>Historical comparisons retain the source report’s eligible periods and coverage rules.</small></nav>
      <section className={styles.analysis} aria-labelledby="analysis-title"><div className={styles.analysisHeading}><h2 id="analysis-title">{current.label}</h2><p>{current.description}</p></div><AnalysisContent key={view} view={view} /><p className={styles.secondary}>Prepared historical report outputs · local fixtures, not synthetic or live readings. Source methods and coverage restrictions retained.</p></section>
    </div>
  </div>;
}
