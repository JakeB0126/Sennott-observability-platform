import { App as Dashboard } from '../app/App.jsx';
import { PrioritiesPage } from '../features/priorities/PrioritiesPage.jsx';
import { ExplorePage } from '../features/explore/ExplorePage.jsx';

export function App() {
  return <Dashboard PrioritiesPage={PrioritiesPage} ExplorePage={ExplorePage} />;
}
