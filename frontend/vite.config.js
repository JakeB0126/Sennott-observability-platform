import process from 'node:process';
import { defineConfig } from 'vitest/config';
import { internalRoomLabels } from './internalRoomLabels.js';
import react from '@vitejs/plugin-react';

// Only allowlisted dashboard requests receive the backend credential.
const proxy = {
  '^/(?:export(?:/unlock)?|api/(?:priorities/live|replays/(?:6107-winter|floor)|floor/(?:latest|snapshot)|rooms/[0-9]{4}/(?:history|estimates)))(?:\\?|$)': {
    target: process.env.SENNOTT_API_ORIGIN || 'http://127.0.0.1:8000',
    headers: { 'X-API-Key': process.env.API_KEY || '' },
    configure(server) {
      server.on('proxyRes', response => {
        delete response.headers['access-control-allow-origin'];
        response.headers['cache-control'] = 'no-store';
      });
    },
  },
};

export default defineConfig({
  plugins: [react(), internalRoomLabels()],
  server: { proxy },
  preview: { proxy },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    restoreMocks: true,
  },
});
