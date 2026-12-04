import { useEffect, useId, useRef, useState } from 'react';
import { appUrl } from '../../app/routes.js';
import { Button } from '../../components/ui/Button.jsx';
import styles from './ExportButton.module.css';

export function ExportButton() {
  const id = useId();
  const dialog = useRef(null), trigger = useRef(null), input = useRef(null), download = useRef(null), request = useRef(null);
  const [open, setOpen] = useState(false), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [started, setStarted] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    const panel = dialog.current;
    panel.showModal();
    input.current?.focus();
    return () => { panel.close(); request.current?.abort(); };
  }, [open]);
  function close() {
    request.current?.abort();
    dialog.current.close();
    setOpen(false);
    setPassword('');
    trigger.current?.focus();
  }
  useEffect(() => { if (error) input.current?.focus(); }, [error]);
  async function submit(event) {
    event.preventDefault();
    if (busy || started) return;
    setBusy(true);
    setError('');
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch(appUrl('/export/unlock'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
        signal: controller.signal,
      });
      if (!response.ok) {
        setError(response.status === 403 ? 'Incorrect export password. Try again.' : response.status === 429
          ? 'An export is already in progress. Try again when it finishes.' : 'Export is unavailable. Please try again later.');
        input.current?.focus();
        return;
      }
      setStarted(true);
      download.current.click();
    } catch {
      if (!controller.signal.aborted) setError('Could not reach the export service. Please try again.');
    } finally {
      setPassword('');
      setBusy(false);
      request.current = null;
    }
  }
  function downloadError(event) {
    const text = event.currentTarget.contentDocument?.body?.textContent;
    if (!text) return;
    try {
      const { detail } = JSON.parse(text);
      if (typeof detail === 'string') {
        setStarted(false);
        setError(detail);
        setOpen(true);
      }
    } catch {
      setStarted(false);
      setError('Export failed. Please try again later.');
      setOpen(true);
    }
  }
  return <>
    <Button ref={trigger} aria-haspopup="dialog" onClick={() => {
      setError(''); setStarted(false); setOpen(true);
    }}>Export all data (CSV)</Button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={id+'-title'} aria-describedby={id+'-description'}
      onCancel={event => { event.preventDefault(); close(); }}>
      <header><h2 id={id+'-title'}>Research data export</h2>
        <button type="button" className={styles.close} aria-label="Close export dialog" onClick={close}>×</button></header>
      <p id={id+'-description'}>Download all stored sensor readings, room metadata, and outdoor conditions as CSV.
        This exports the entire database history, regardless of your current room or date selection.</p>
      {started ? <>
        <p role="status">Preparing your CSV. Your browser will download it when ready. You can close this dialog and keep exploring.</p>
        <Button onClick={close}>Close</Button>
      </> : <form onSubmit={submit}>
        <p className={styles.note}>For data research. Full exports can take time and require the separate export password.</p>
        <label htmlFor={id+'-password'}>Export password</label>
        <input ref={input} id={id+'-password'} type="password" autoComplete="off" required maxLength={256}
          value={password} disabled={busy} onChange={event => setPassword(event.target.value)}
          aria-invalid={!!error} aria-describedby={error ? id+'-error' : undefined}/>
        {error && <p id={id+'-error'} role="alert">{error}</p>}
        <footer><Button onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy || !password}>{busy ? 'Checking password…' : 'Download CSV'}</Button></footer>
      </form>}
    </dialog>
    <a ref={download} hidden href={appUrl('/export')} target={id+'-download'}>Download CSV</a>
    <iframe hidden title="Research CSV download" name={id+'-download'} onLoad={downloadError}/>
  </>;
}
