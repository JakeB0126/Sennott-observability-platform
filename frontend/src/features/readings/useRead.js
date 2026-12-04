import { useEffect, useState } from 'react';
import { appUrl } from '../../app/routes.js';

export function useRead(url, revision = 0, keepPrevious = false) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(appUrl(url), { signal: controller.signal, cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw Error('Request failed');
        return response.json();
      })
      .then(data => { if (!controller.signal.aborted) setResult({ url, revision, data }); })
      .catch(() => {
        if (!controller.signal.aborted) setResult(previous => ({
          url, revision, error: true, data: keepPrevious && previous?.url === url ? previous.data : undefined,
        }));
      });
    return () => controller.abort();
  }, [url, revision, keepPrevious]);
  if (keepPrevious && result?.url === url && result.revision !== revision) return {data:result.data, error:result.error, refreshing:true};
  return result?.url === url && result.revision === revision ? result : {};
}

// Give the quarter-hour collector time to finish its per-device requests.
const quarterHour = 15 * 60 * 1000;
const collectionGrace = 60 * 1000;

export function useLiveRefresh(enabled = true) {
  const [revision, refresh] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let timer;
    function schedule() {
      const elapsed = (Date.now() - collectionGrace) % quarterHour;
      timer = window.setTimeout(() => {
        if (!document.hidden) refresh(n => n + 1);
        schedule();
      }, quarterHour - elapsed);
    }
    function onVisibility() {
      if (!document.hidden) refresh(n => n + 1);
    }
    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled]);
  return [revision, refresh];
}
