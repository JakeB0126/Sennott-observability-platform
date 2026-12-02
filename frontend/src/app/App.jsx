import { useEffect, useState } from 'react';
import { AppLayout } from './AppLayout.jsx';
import { IssueQueue } from '../features/readings/ReadingsPages.jsx';
import { ReplayQueue } from '../features/readings/ReplayQueue.jsx';
import { FloorExplorer } from '../features/floorMap/FloorExplorer.jsx';
import { StatePanel } from '../components/ui/StatePanel.jsx';
import { routes } from './routes.js';
const readPath = () => window.location.pathname.replace(/\/$/, '') || '/';
export function App({ PrioritiesPage = IssueQueue, ExplorePage = FloorExplorer }) {
  const [path, setPath] = useState(readPath);
  const [visited, setVisited] = useState(() => [readPath()]);
  const isPriorities = path === '/' || path === routes.priorities;
  useEffect(() => {
    function pop() { const next = readPath(); setPath(next); setVisited(old => old.includes(next) ? old : [...old, next]); }
    window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop);
  }, []);
  useEffect(() => { document.title = `${path === routes.explore ? 'Explore' : 'Priorities'} · Sennott Observability Platform`; }, [path]);
  function navigate(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); const next = event.currentTarget.pathname;
    window.history.pushState({}, '', next); setPath(next); setVisited(old => old.includes(next) ? old : [...old, next]);
    document.getElementById('main-content')?.focus();
  }
  return <AppLayout path={path} onNavigate={navigate}>
    {(isPriorities || visited.some(p => p === '/' || p === routes.priorities)) && <div hidden={!isPriorities}><PrioritiesPage /></div>}
    {path === '/priorities/replay' && <ReplayQueue />}
    {path === routes.explore && <ExplorePage />}
    {!isPriorities && path !== routes.explore && path !== '/priorities/replay' && <StatePanel title="This page is not implemented" description="Priorities and Explore are available. Issue Detail is not implemented."><a href={routes.priorities} onClick={navigate}>Return to Priorities</a></StatePanel>}
  </AppLayout>;
}
