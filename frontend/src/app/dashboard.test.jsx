import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App.jsx';
import { useRead } from '../features/readings/useRead.js';

const Priorities = () => <h1>Priority contents</h1>;
const Explore = () => <h1>Explore contents</h1>;

beforeEach(() => {
  vi.stubEnv('BASE_URL', '/dashboard/');
  window.history.replaceState({}, '', '/dashboard/');
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

it('opens the dashboard and keeps navigation inside its deployment prefix', async () => {
  render(<App PrioritiesPage={Priorities} ExplorePage={Explore} />);
  expect(screen.getByRole('heading', { name: 'Priority contents' })).toBeVisible();
  const explore = screen.getByRole('link', { name: 'Explore' });
  expect(explore).toHaveAttribute('href', '/dashboard/explore');
  await userEvent.click(explore);
  expect(window.location.pathname).toBe('/dashboard/explore');
  expect(screen.getByRole('heading', { name: 'Explore contents' })).toBeVisible();
  await userEvent.click(screen.getByRole('link', { name: 'Priorities' }));
  expect(window.location.pathname).toBe('/dashboard/priorities');
  expect(screen.getByRole('heading', { name: 'Priority contents' })).toBeVisible();
});

it('opens a nested Explore URL directly without losing its sensor selection', () => {
  window.history.replaceState({}, '', '/dashboard/explore?room=6107&sensor=16');
  render(<App PrioritiesPage={Priorities} ExplorePage={Explore} />);
  expect(screen.getByRole('heading', { name: 'Explore contents' })).toBeVisible();
  expect(window.location.search).toBe('?room=6107&sensor=16');
});

it('requests readings through the dashboard proxy without a browser API key', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ rooms: [] }) });
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(() => useRead('/api/floor/latest'));
  await waitFor(() => expect(result.current.data).toEqual({ rooms: [] }));
  expect(fetch).toHaveBeenCalledWith('/dashboard/api/floor/latest', {
    signal: expect.any(AbortSignal), cache: 'no-store',
  });
});
