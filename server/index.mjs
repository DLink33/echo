import { readFile } from 'node:fs/promises';
import { env, argv } from 'node:process';
import { createTransport } from './transport.mjs';
import { createLobbyService } from './lobbies.mjs';

const lan = argv.includes('--lan');
let origin;
let tls;
let host = '127.0.0.1';
let port = Number(env.ECHO_PORT ?? 8080);

if (lan) {
  if (!env.ECHO_ORIGIN || !env.ECHO_CERT || !env.ECHO_KEY)
    throw new Error('LAN mode requires ECHO_ORIGIN, ECHO_CERT and ECHO_KEY.');
  const url = new URL(env.ECHO_ORIGIN);
  if (url.protocol !== 'https:' || url.origin !== env.ECHO_ORIGIN)
    throw new Error(
      'ECHO_ORIGIN must be an HTTPS origin with no trailing slash.'
    );
  origin = url.origin;
  port = Number(url.port || 443);
  host = env.ECHO_BIND ?? url.hostname.replace(/^\[|\]$/g, '');
  tls = {
    cert: await readFile(env.ECHO_CERT),
    key: await readFile(env.ECHO_KEY),
  };
}

const app = createTransport({ origin, tls, createService: createLobbyService });
await app.listen(port, host);
console.log('ECHO multiplayer is available at ' + app.origin + '/echo/');
