import { useEffect, useState } from 'react';

export function useRead(url, revision = 0) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw Error('Request failed');
        return response.json();
      })
      .then(data => { if (!controller.signal.aborted) setResult({ url, revision, data }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ url, revision, error: true }); });
    return () => controller.abort();
  }, [url, revision]);
  return result?.url === url && result.revision === revision ? result : {};
}
