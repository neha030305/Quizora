import type { Server, Socket } from 'socket.io';
import { validateAccessToken } from './db.js';
import { isAccessRequired } from './routes/access.js';
import { roomManager } from './services/roomManager.js';
import { QuizConfig } from './types.js';

export function registerSocketHandlers(io: Server) {
  roomManager.attachIo(io);

  // Enforce owner-approved access code on WebSocket connections when ACCESS_REQUIRED=true
  io.use((socket, next) => {
    if (!isAccessRequired()) {
      next();
      return;
    }
    const token =
      typeof socket.handshake.auth?.accessToken === 'string'
        ? socket.handshake.auth.accessToken
        : undefined;
    if (validateAccessToken(token).valid) {
      next();
      return;
    }
    next(new Error('Access approval required. Please enter a valid invite code.'));
  });

  io.on('connection', (socket: Socket) => {
    socket.on(
      'room:create',
      (
        payload: { displayName: string; topicId: string; config: QuizConfig },
        callback?: (res: Record<string, unknown>) => void
      ) => {
        try {
          const result = roomManager.createRoom({
            socketId: socket.id,
            displayName: payload.displayName,
            topicId: payload.topicId,
            config: payload.config,
          });
          socket.join(result.room.code);
          callback?.({ ok: true, ...result });
        } catch (err) {
          const message = (err as Error).message;
          socket.emit('room:error', { message });
          callback?.({ ok: false, error: message });
        }
      }
    );

    socket.on(
      'room:join',
      (
        payload: {
          code: string;
          displayName: string;
          sessionToken?: string;
        },
        callback?: (res: Record<string, unknown>) => void
      ) => {
        try {
          const result = roomManager.joinRoom({
            socketId: socket.id,
            code: payload.code,
            displayName: payload.displayName,
            sessionToken: payload.sessionToken,
          });
          socket.join(result.room.code);
          callback?.({ ok: true, ...result });
        } catch (err) {
          const message = (err as Error).message;
          socket.emit('room:error', { message });
          callback?.({ ok: false, error: message });
        }
      }
    );

    socket.on(
      'room:start',
      async (
        payload: { code: string; creatorToken: string },
        callback?: (res: Record<string, unknown>) => void
      ) => {
        try {
          await roomManager.startRoom(payload);
          callback?.({ ok: true });
        } catch (err) {
          const message = (err as Error).message;
          socket.emit('room:error', { message });
          callback?.({ ok: false, error: message });
        }
      }
    );

    socket.on(
      'room:kick',
      (
        payload: { code: string; creatorToken: string; targetPlayerId: string },
        callback?: (res: Record<string, unknown>) => void
      ) => {
        try {
          roomManager.kickPlayer(payload);
          callback?.({ ok: true });
        } catch (err) {
          callback?.({ ok: false, error: (err as Error).message });
        }
      }
    );

    socket.on('room:ready', (payload: { code: string }) => {
      roomManager.toggleReady({ socketId: socket.id, code: payload.code });
    });

    socket.on(
      'room:update_config',
      (
        payload: { code: string; creatorToken: string; config: Partial<QuizConfig> },
        callback?: (res: Record<string, unknown>) => void
      ) => {
        try {
          roomManager.updateRoomConfig(payload);
          callback?.({ ok: true });
        } catch (err) {
          callback?.({ ok: false, error: (err as Error).message });
        }
      }
    );

    socket.on('room:reaction', (payload: { code: string; emoji: string }) => {
      roomManager.sendReaction({
        socketId: socket.id,
        code: payload.code,
        emoji: payload.emoji,
      });
    });

    socket.on(
      'room:answer',
      (payload: {
        code: string;
        questionId: string;
        selectedIndex: number | null;
      }) => {
        roomManager.recordAnswer({
          socketId: socket.id,
          code: payload.code,
          questionId: payload.questionId,
          selectedIndex: payload.selectedIndex,
        });
      }
    );

    socket.on('room:submit', (payload: { code: string }) => {
      roomManager.submitPlayer({
        socketId: socket.id,
        code: payload.code,
      });
    });

    socket.on(
      'room:rematch',
      (
        payload: { code: string; creatorToken: string },
        callback?: (res: Record<string, unknown>) => void
      ) => {
        try {
          roomManager.rematch(payload);
          callback?.({ ok: true });
        } catch (err) {
          callback?.({ ok: false, error: (err as Error).message });
        }
      }
    );

    socket.on('room:leave', (payload: { code: string }) => {
      socket.leave(payload.code);
      roomManager.leaveRoom(socket.id, payload.code);
    });

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });
}
