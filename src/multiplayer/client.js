import { VERSION } from './protocol.js';

export class MultiplayerClient {
  constructor(onSnapshot, onMessage, onStatus) {
    this.onSnapshot = onSnapshot;
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.enabled = false;
    this.sequence = 0;
    this.prefix = Math.random().toString(36).slice(2);
  }

  open() {
    this.enabled = true;
    this.connect();
  }

  async connect() {
    const attempt = Symbol();
    this.attempt = attempt;
    this.onStatus('Connecting…', false);
    try {
      const response = await fetch('/session', { method: 'POST' });
      if (!response.ok) throw new Error('Session request failed');
      if (attempt !== this.attempt) return;
      const url = new URL('/ws', location.href);
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(url);
      this.socket = socket;
      socket.onmessage = event => {
        if (socket !== this.socket) return;
        const packet = JSON.parse(event.data);
        if (packet.v !== VERSION) return;
        if (packet.type === 'replaced') {
          this.replaced();
        } else if (packet.type === 'snapshot') {
          this.onStatus('', true);
          this.onSnapshot(packet);
        } else {
          this.onMessage(packet);
        }
      };
      socket.onclose = event => {
        if (socket !== this.socket) return;
        if (event.code === 4001) this.replaced();
        else this.retry();
      };
    } catch {
      if (attempt === this.attempt) this.retry();
    }
  }

  replaced() {
    this.close();
    this.onStatus(
      'This session moved to another tab. Open Multiplayer again to take over.',
      false
    );
  }

  retry() {
    if (!this.enabled) return;
    this.onStatus('Connection lost. Reconnecting…', false);
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.connect(), 1500);
  }

  close() {
    this.enabled = false;
    this.attempt = null;
    clearTimeout(this.retryTimer);
    const socket = this.socket;
    this.socket = null;
    socket?.close();
  }

  send(type, data, room, match, decision) {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    const id = this.prefix + '-' + ++this.sequence;
    this.socket.send(
      JSON.stringify({ v: VERSION, id, type, data, room, match, decision })
    );
    return id;
  }
}
