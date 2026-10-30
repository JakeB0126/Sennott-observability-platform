import { useEffect, useState } from 'react';
import { priorities } from '../../mocks/priorities.js';
import { getDevScenario } from '../../mocks/scenarios.js';

// No network adapter, timers that poll, or issue evaluation in this frontend slice.
export function usePriorities() {
  const [scenario, setScenario] = useState(() => getDevScenario(window.location.search, import.meta.env.DEV));
  const [state, setState] = useState({ status: 'loading', records: [] });

  useEffect(() => {
    let cancelled = false;
    // A microtask models an asynchronous local source without a live endpoint.
    Promise.resolve().then(() => {
      if (cancelled || scenario === 'loading') return;
      setState(scenario === 'error'
        ? { status: 'error', records: [] }
        : { status: 'ready', records: scenario === 'empty' ? [] : priorities });
    });
    return () => { cancelled = true; };
  }, [scenario]);

  function retry() {
    setState({ status: 'loading', records: [] });
    setScenario('ready');
  }

  return { ...state, retry, initialSearch: scenario === 'no-results' ? 'no-such-room' : '' };
}
