import { useEffect, useState } from 'react';
import { AppLayout } from './AppLayout.jsx';
import { IssueQueue } from '../features/readings/ReadingsPages.jsx';
import { FloorReplay } from '../features/readings/FloorReplay.jsx';
import { ReplayQueue } from '../features/readings/ReplayQueue.jsx';
import { FloorExplorer } from '../features/floorMap/FloorExplorer.jsx';
import { StatePanel } from '../components/ui/StatePanel.jsx';
import { appRoute, appUrl, routes } from './routes.js';
const readPath = () => appRoute(window.location.pathname);
export function App({ PrioritiesPage = IssueQueue, ExplorePage = FloorExplorer }) {
  const [path, setPath] = useState(readPath);
  const [visited, setVisited] = useState(() => [readPath()]);
  const isPriorities = path === '/' || path === routes.priorities;
  useEffect(() => {
    function pop() { const next = readPath(); setPath(next); setVisited(old => old.includes(next) ? old : [...old, next]); }
    window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop);
  }, []);
  useEffect(() => {
    const view = path.startsWith('/priorities/replay') ? 'Historical Replay' : path === routes.explore ? 'Explore' : 'Priorities';
    document.title = view + ' | Sennott Observability Platform';
  }, [path]);
  function navigate(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); const next = appRoute(event.currentTarget.pathname);
    window.history.pushState({}, '', event.currentTarget.pathname + event.currentTarget.search); setPath(next); setVisited(old => old.includes(next) ? old : [...old, next]);
    document.getElementById('main-content')?.focus();
  }
  return <AppLayout path={path} onNavigate={navigate}>
    {(isPriorities || visited.some(p => p === '/' || p === routes.priorities)) && <div hidden={!isPriorities}><PrioritiesPage active={isPriorities} onNavigate={navigate} /></div>}
    {path === '/priorities/replay' && <FloorReplay />}
    {path === '/priorities/replay/6107' && <ReplayQueue />}
    {path === routes.explore && <ExplorePage />}
    {!isPriorities && path !== routes.explore && path !== '/priorities/replay' && path !== '/priorities/replay/6107' && <StatePanel title="This page is not implemented" description="Priorities and Explore are available. Issue Detail is not implemented."><a href={appUrl(routes.priorities)} onClick={navigate}>Return to Priorities</a></StatePanel>}
  </AppLayout>;
}
