// Local operator preview only. A public build has no roster handler.
import { readFile } from 'node:fs/promises';

export function internalRoomLabels() {
  function configure(server) {
    server.middlewares.use('/internal/room-label', async (req, res) => {
      const id = /^\/(6\d{3})$/.exec(req.url)?.[1];
      res.setHeader('Cache-Control', 'private, no-store');
      if (!id || req.method !== 'GET' || req.socket.remoteAddress !== '127.0.0.1' ||
          !/^127\.0\.0\.1(:\d+)?$/.test(req.headers.host ?? '') ||
          req.headers['sec-fetch-site'] !== 'same-origin' || req.headers.forwarded || req.headers['x-forwarded-for']) {
        res.writeHead(404).end();
        return;
      }
      let label = null;
      try {
        const file = await readFile(new URL('../.env.room-labels', import.meta.url), 'utf8');
        label = JSON.parse(file)[id] ?? null;
      } catch { /* A checkout without the private roster uses generic labels. */ }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ label }));
    });
  }
  return {name: 'internal-room-labels', configureServer: configure, configurePreviewServer: configure};
}
