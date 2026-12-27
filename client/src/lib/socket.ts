import { io, Socket } from 'socket.io-client';
import { getSavedAccessToken } from './api';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: true,
      auth: (cb) => {
        cb({ accessToken: getSavedAccessToken() });
      },
    });
  }
  return socketInstance;
}

export function reconnectSocketWithToken() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance.connect();
  }
}
