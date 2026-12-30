import { randomBytes } from 'node:crypto';
import { createServer as httpServer } from 'node:http';
import { createServer as httpsServer } from 'node:https';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { MAX_MESSAGE, VERSION } from '../src/multiplayer/protocol.js';

const COOKIE = 'echo_session';
const SESSION_MS = 60 * 60_000;
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const systemClock = {
  now: () => performance.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: timer => clearTimeout(timer),
};

export class RequestError extends Error {}

export function send(socket, message) {
  if (socket?.readyState !== WebSocket.OPEN) return;
  if (socket.bufferedAmount > 256 * 1024) return socket.terminate();
  socket.send(JSON.stringify({ v: VERSION, ...message }));
}

function validCommand(value) {
  return (
    value &&
    Object.getPrototypeOf(value) === Object.prototype &&
    value.v === VERSION &&
    typeof value.id === 'string' &&
    /^[\w-]{1,64}$/.test(value.id) &&
    typeof value.type === 'string' &&
    /^[a-z][a-z-]{0,31}$/.test(value.type) &&
    (value.room === undefined ||
      (typeof value.room === 'string' && /^[\w-]{1,64}$/.test(value.room))) &&
    (value.match === undefined || Number.isSafeInteger(value.match)) &&
    (value.decision === undefined || Number.isSafeInteger(value.decision)) &&
    (value.data === undefined ||
      (value.data && Object.getPrototypeOf(value.data) === Object.prototype))
  );
}

export function createTransport({
  origin,
  tls,
  createService,
  root = resolve('dist'),
  clock = systemClock,
  heartbeatMs = 5000,
}) {
  const sessions = new Map();
  const addresses = new Map();
  const service = createService({ clock, sessions, send });
  const websocket = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE,
    perMessageDeflate: false,
  });
  let expectedOrigin = origin;
  const sessionFor = req => {
    const token = req.headers.cookie
      ?.split(';')
      .map(part => part.trim())
      .find(part => part.startsWith(COOKIE + '='))
      ?.slice(COOKIE.length + 1);
    return sessions.get(token);
  };

  function admitted(req) {
    const address = req.socket.remoteAddress;
    const now = clock.now();
    const bucket = addresses.get(address);
    if (!bucket || now - bucket.since >= 60_000) {
      if (!bucket && addresses.size >= 1024) return false;
      addresses.set(address, { since: now, count: 1 });
      return true;
    }
    return ++bucket.count <= 90;
  }

  async function handle(req, res) {
    const host = expectedOrigin && new URL(expectedOrigin).host;
    if (req.headers.host !== host) {
      res.writeHead(403).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.url === '/session' && req.method === 'POST') {
      if (req.headers.origin !== expectedOrigin)
        return res.writeHead(403).end();
      let session = sessionFor(req);
      if (!session) {
        if (!admitted(req) || sessions.size >= 1024)
          return res.writeHead(429).end();
        const token = randomBytes(32).toString('base64url');
        session = { socket: null, changed: clock.now(), replies: new Map() };
        sessions.set(token, session);
        res.setHeader(
          'Set-Cookie',
          COOKIE +
            '=' +
            token +
            '; Path=/; HttpOnly; SameSite=Strict' +
            (tls ? '; Secure' : '')
        );
      }
      session.changed = clock.now();
      return res.writeHead(204, { 'Cache-Control': 'no-store' }).end();
    }
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return res.writeHead(405).end();
    const pathname = new URL(req.url, expectedOrigin).pathname;
    if (pathname === '/' || pathname === '/echo')
      return res.writeHead(302, { Location: '/echo/' }).end();
    const html = pathname === '/echo/' || pathname === '/echo/index.html';
    const asset = /^\/echo\/assets\/[\w.-]+$/.test(pathname);
    const type = CONTENT_TYPES[extname(pathname)];
    if (!html && (!asset || !type)) return res.writeHead(404).end();
    try {
      const file = html ? 'index.html' : pathname.slice('/echo/'.length);
      let body = await readFile(resolve(root, file));
      if (html)
        body = body
          .toString()
          .replace(
            '</head>',
            '<meta name="echo-multiplayer" content="enabled"></head>'
          );
      res
        .writeHead(200, {
          'Content-Type': html ? CONTENT_TYPES['.html'] : type,
          'Cache-Control': html ? 'no-store' : 'public, max-age=3600',
        })
        .end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404).end();
    }
  }
  const listener = (req, res) =>
    handle(req, res).catch(() => res.writeHead(400).end());
  const server = tls ? httpsServer(tls, listener) : httpServer(listener);
  server.on('upgrade', (req, socket, head) => {
    const session = sessionFor(req);
    if (
      req.url !== '/ws' ||
      req.headers.origin !== expectedOrigin ||
      req.headers.host !== new URL(expectedOrigin).host ||
      !session ||
      !admitted(req)
    ) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    websocket.handleUpgrade(req, socket, head, ws => connect(ws, session));
  });

  function connect(socket, session) {
    const previous = session.socket;
    session.socket = socket;
    if (previous) {
      send(previous, { type: 'replaced' });
      previous.close(4001, 'Session replaced');
    }
    socket.alive = true;
    socket.on('pong', () => {
      socket.alive = true;
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      if (session.socket !== socket) return;
      session.socket = null;
      session.changed = clock.now();
      service.disconnect(session);
    });
    let actionTokens = 30;
    let actionTime = clock.now();
    socket.on('message', (raw, binary) => {
      if (session.socket !== socket) return;
      const now = clock.now();
      actionTokens = Math.min(30, actionTokens + (now - actionTime) * 0.015);
      actionTime = now;
      if (actionTokens < 1) return socket.close(1008, 'Too many messages');
      actionTokens--;
      let command;
      try {
        if (!binary) command = JSON.parse(raw.toString());
      } catch {
        // Malformed commands get the same response as an invalid envelope.
      }
      if (!validCommand(command)) {
        send(socket, {
          type: 'error',
          message: 'Invalid multiplayer message.',
        });
        return;
      }
      const { id } = command;
      if (session.replies.has(id)) {
        send(socket, session.replies.get(id));
        service.snapshot(session);
        return;
      }
      let reply;
      try {
        service.command(session, command);
        reply = { type: 'ack', id };
      } catch (error) {
        if (!(error instanceof RequestError))
          console.error('Unexpected multiplayer command failure');
        reply = {
          type: 'error',
          id,
          message:
            error instanceof RequestError
              ? error.message
              : 'The action could not be completed.',
        };
      }
      session.replies.set(id, reply);
      if (session.replies.size > 128)
        session.replies.delete(session.replies.keys().next().value);
      send(socket, reply);
      if (reply.type === 'error' || command.type === 'sync')
        service.snapshot(session);
    });
    service.connect(session);
  }

  let heartbeat;
  function pulse() {
    const now = clock.now();
    for (const socket of websocket.clients) {
      if (!socket.alive) socket.terminate();
      else if (socket.readyState === WebSocket.OPEN) {
        socket.alive = false;
        socket.ping();
      }
    }
    for (const [token, session] of sessions) {
      if (
        !session.socket &&
        !session.room &&
        now - session.changed >= SESSION_MS
      )
        sessions.delete(token);
    }
    for (const [address, bucket] of addresses)
      if (now - bucket.since >= 60_000) addresses.delete(address);
    heartbeat = clock.set(pulse, heartbeatMs);
  }

  return {
    server,
    service,
    sessions,
    get origin() {
      return expectedOrigin;
    },
    async listen(port = 0, host = '127.0.0.1') {
      await new Promise((accept, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.removeListener('error', reject);
          accept();
        });
      });
      expectedOrigin ??= 'http://127.0.0.1:' + server.address().port;
      heartbeat = clock.set(pulse, heartbeatMs);
    },
    async close() {
      clock.clear(heartbeat);
      service.close();
      for (const socket of websocket.clients) socket.terminate();
      await new Promise(done => server.close(done));
    },
  };
}
