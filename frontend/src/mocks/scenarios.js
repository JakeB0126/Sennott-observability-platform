const scenarios = new Set(['ready', 'loading', 'error', 'empty', 'no-results']);

export function getDevScenario(search, isDevelopment) {
  if (!isDevelopment) return 'ready';
  const requested = new URLSearchParams(search).get('mockState');
  return scenarios.has(requested) ? requested : 'ready';
}
