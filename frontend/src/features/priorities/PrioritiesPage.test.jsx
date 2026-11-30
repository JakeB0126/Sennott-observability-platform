import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { App } from '../../test/ResearchApp.jsx';

function show(search = '') {
  window.history.replaceState({}, '', `/priorities${search}`);
  return render(<App />);
}
async function ready() { await screen.findByText('Example room A'); }
function bodyRows() { return within(screen.getByRole('table')).getAllByRole('row').slice(1); }

describe('Priorities interactions', () => {
  it('combines all controls, reports counts, and clearing restores the full queue', async () => {
    const user = userEvent.setup(); show(); await ready();
    await user.type(screen.getByRole('searchbox'), 'example room');
    await user.selectOptions(screen.getByLabelText('Priority', { exact: true }), 'review');
    await user.selectOptions(screen.getByLabelText('Issue type'), 'humidity');
    expect(bodyRows()).toHaveLength(1);
    expect(bodyRows()[0]).toHaveTextContent('Example room D');
    expect(screen.getByText('Showing 1 of 7 illustrative items')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters', exact: true }));
    expect(bodyRows()).toHaveLength(7);
    expect(screen.getByRole('searchbox')).toHaveFocus();
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByLabelText('Priority', { exact: true })).toHaveValue('all');
    expect(screen.getByLabelText('Issue type')).toHaveValue('all');
  });
  it('searches by sensor, offers useful no-match recovery, and sorts both directions', async () => {
    const user = userEvent.setup(); show(); await ready();
    const search = screen.getByRole('searchbox');
    await user.type(search, 'demo-06');
    expect(bodyRows()).toHaveLength(1);
    expect(bodyRows()[0]).toHaveTextContent('Online');
    expect(bodyRows()[0]).toHaveTextContent('Stale · 52 min ago');
    await user.selectOptions(screen.getByLabelText('Priority', { exact: true }), 'review-soon');
    expect(screen.getByRole('heading', { name: 'No matching results' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
    await user.click(screen.getByRole('button', { name: /Priority: highest first/ }));
    expect(bodyRows()[0]).toHaveTextContent('Example room F');
    expect(screen.getByRole('columnheader', { name: /Priority/ })).toHaveAttribute('aria-sort', 'ascending');
    await user.click(screen.getByRole('button', { name: /Priority: lowest first/ }));
    expect(bodyRows()[0]).toHaveTextContent('Example room A');
  });
  it('keeps missing, stale, insufficient history and refresh evidence distinct', async () => {
    show(); await ready();
    const missing = bodyRows().find(row => row.textContent.includes('Example room E'));
    expect(missing).toHaveTextContent('No current reading');
    expect(missing).toHaveTextContent('Unknown');
    expect(missing).toHaveTextContent('Timestamp unavailable');
    expect(missing).not.toHaveTextContent('0.0 °F');
    expect(bodyRows()[6]).toHaveTextContent('Not established');
    expect(screen.getByText(/Last successful refresh/)).toHaveTextContent('10:40 AM');
    expect(screen.getByText(/Local mock snapshot/)).toBeInTheDocument();
  });
  it('supports keyboard filtering and leaves unimplemented destinations inert and labeled', async () => {
    const user = userEvent.setup(); show(); await ready();
    await user.tab(); expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus();
    await user.tab(); expect(screen.getByRole('link', { name: 'Priorities' })).toHaveFocus();
    await user.tab(); expect(screen.getByRole('link', { name: 'Explore', exact: true })).toHaveFocus();
    await user.tab(); expect(screen.getByRole('searchbox')).toHaveFocus();
    await user.keyboard('DEMO-03'); expect(bodyRows()).toHaveLength(1);
    await user.tab(); expect(screen.getByLabelText('Priority', { exact: true })).toHaveFocus();
    const issue = screen.getByRole('button', { name: /Review cool readings/ });
    expect(issue).toHaveAttribute('aria-disabled', 'true');
    issue.focus(); await user.keyboard('{Enter}');
    expect(window.location.pathname).toBe('/priorities');
    expect(screen.getByText('Issue Detail is not implemented yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore', exact: true })).toHaveAttribute('href', '/explore');
  });
  it('has no detectable accessibility violations (contrast checked in the browser)', async () => {
    const { container } = show(); await ready();
    // jsdom has no canvas. Tell axe that feature is unavailable, rather than
    // emitting jsdom's unsupported getContext warning during text measurement.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map(({ id, nodes }) => ({ id, elements: nodes.map(n => n.html) }))).toEqual([]);
  });
});

describe('development states', () => {
  it('holds loading without claiming normal conditions or showing fake zeros', async () => {
    show('?mockState=loading');
    expect(await screen.findByRole('heading', { name: 'Loading review queue…' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeDisabled();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
  it('shows an error and retries the local fixture successfully', async () => {
    const user = userEvent.setup(); show('?mockState=error');
    expect(await screen.findByRole('alert')).toHaveTextContent('does not mean there are no issues');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await ready(); expect(bodyRows()).toHaveLength(7);
  });
  it('separates no qualifying issues from no matching filters', async () => {
    show('?mockState=empty');
    expect(await screen.findByRole('heading', { name: 'No qualifying issues' })).toBeInTheDocument();
    expect(screen.getByText(/not confirmation of normal conditions everywhere/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear all filters' })).not.toBeInTheDocument();
  });
  it('makes the no-results scenario recoverable using the same real filter controls', async () => {
    const user = userEvent.setup(); show('?mockState=no-results');
    expect(await screen.findByRole('heading', { name: 'No matching results' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('no-such-room');
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(bodyRows()).toHaveLength(7);
  });
  it('handles unimplemented direct URLs without creating a broken destination', () => {
    window.history.replaceState({}, '', '/issue/unimplemented'); render(<App />);
    expect(screen.getByRole('heading', { name: 'This page is not implemented' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to Priorities' })).toHaveAttribute('href', '/priorities');
  });
});
