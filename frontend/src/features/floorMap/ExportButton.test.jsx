import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExportButton } from './ExportButton.jsx';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function openDialog() {
  render(<ExportButton />);
  await userEvent.click(screen.getByRole('button', { name: 'Export all data (CSV)' }));
  return screen.getByLabelText('Export password');
}

it('explains the full export scope, focuses the password, and clears it on cancel', async () => {
  const input = await openDialog();
  expect(screen.getByRole('dialog')).toHaveAccessibleName('Research data export');
  expect(screen.getByRole('dialog')).toHaveTextContent('entire database history');
  expect(input).toHaveAttribute('type', 'password');
  expect(input).toHaveFocus();
  await userEvent.type(input, 'test-password');
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('button', { name: 'Export all data (CSV)' })).toHaveFocus();
  await userEvent.click(screen.getByRole('button', { name: 'Export all data (CSV)' }));
  expect(screen.getByLabelText('Export password')).toHaveValue('');
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: true, cancelable: true }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it.each([[403, 'Incorrect export password'], [429, 'An export is already in progress'], [503, 'Export is unavailable']])(
  'shows a useful error for HTTP %s without starting a download', async (status, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await userEvent.type(await openDialog(), 'test-password');
    await userEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(click).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Export password')).toHaveValue('');
  },
);

it('unlocks with a JSON password and starts a native download without fetching the CSV into memory', async () => {
  vi.stubEnv('BASE_URL', '/dashboard/');
  const fetch = vi.fn().mockResolvedValue({ ok: true, status: 204 });
  vi.stubGlobal('fetch', fetch);
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await userEvent.type(await openDialog(), 'test-password');
  await userEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Preparing your CSV');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('/dashboard/export/unlock', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ password: 'test-password' }),
  }));
  expect(click).toHaveBeenCalledTimes(1);
  expect(click.mock.instances[0]).toHaveAttribute('href', '/dashboard/export');
  expect(screen.queryByLabelText('Export password')).not.toBeInTheDocument();
});
