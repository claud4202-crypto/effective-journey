import { io, type Socket } from 'socket.io-client';
import { getApiBase } from './api';

let socket: Socket | null = null;

function deriveSocketTarget(): string | undefined {
  const apiBase = getApiBase();
  if (apiBase.startsWith('http://') || apiBase.startsWith('https://')) {
    // Strip trailing /api so socket.io connects to the same origin.
    return apiBase.replace(/\/api$/, '');
  }
  // Relative path → same origin as the page (works with Vite proxy too).
  return undefined;
}

export function connectSocket(token: string): Socket {
  if (socket?.connected) return socket;
  if (socket) socket.disconnect();
  const target = deriveSocketTarget();
  socket = target
    ? io(target, {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 800,
        reconnectionDelayMax: 4000,
        path: '/socket.io',
      })
    : io({
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 800,
        reconnectionDelayMax: 4000,
      });
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
