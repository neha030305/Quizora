import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import { getTopicById, logActivity, saveMatchHistory } from '../db.js';
import {
  MatchResultPayload,
  QuestionRecord,
  QuizConfig,
  RoomStatus,
} from '../types.js';
import { selectQuizQuestions, stripAnswers } from './questionService.js';
import { scoreMatch } from './scoring.js';

export interface RoomPlayer {
  id: string;
  sessionToken: string;
  socketId: string | null;
  displayName: string;
  isCreator: boolean;
  ready: boolean;
  joinedAt: string;
  answers: Record<string, number | null>;
  submitted: boolean;
  submittedAt: number | null;
  disconnectedAt: number | null;
}

export interface Room {
  code: string;
  topicId: string;
  topicName: string;
  config: QuizConfig;
  status: RoomStatus;
  creatorToken: string;
  players: RoomPlayer[];
  questions: QuestionRecord[];
  usedQuestionIds: Set<string>;
  note?: string;
  createdAt: string;
  startedAt: number | null;
  endsAt: number | null;
  countdownTimer?: NodeJS.Timeout;
  matchTimer?: NodeJS.Timeout;
  progressThrottleTimer?: NodeJS.Timeout;
  lastResult?: MatchResultPayload;
}

export interface PublicRoomState {
  code: string;
  topicId: string;
  topicName: string;
  config: QuizConfig;
  status: RoomStatus;
  note?: string;
  players: Array<{
    id: string;
    displayName: string;
    isCreator: boolean;
    ready: boolean;
    connected: boolean;
    answeredCount: number;
    submitted: boolean;
  }>;
  totalQuestions: number;
  endsAt: number | null;
  maxPlayers: number;
}

const MAX_PLAYERS_DEFAULT = 50;
const MAX_PLAYERS_LIMIT = 200;

class RoomManager {
  private rooms = new Map<string, Room>();
  private io: Server | null = null;

  attachIo(io: Server) {
    this.io = io;
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      if (!this.rooms.has(code)) return code;
    }
    return String(Date.now()).slice(-6);
  }

  private toPublicState(room: Room): PublicRoomState {
    return {
      code: room.code,
      topicId: room.topicId,
      topicName: room.topicName,
      config: room.config,
      status: room.status,
      note: room.note,
      players: room.players.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        isCreator: p.isCreator,
        ready: p.ready,
        connected: p.socketId !== null,
        answeredCount: Object.values(p.answers).filter((v) => v !== null && v !== undefined)
          .length,
        submitted: p.submitted,
      })),
      totalQuestions: room.questions.length || room.config.questionCount,
      endsAt: room.endsAt,
      maxPlayers: room.config.maxPlayers ?? MAX_PLAYERS_DEFAULT,
    };
  }

  private emitRoomState(room: Room) {
    this.io?.to(room.code).emit('room:state', this.toPublicState(room));
  }

  private emitProgress(room: Room) {
    if (room.progressThrottleTimer) {
      clearTimeout(room.progressThrottleTimer);
      room.progressThrottleTimer = undefined;
    }
    this.io?.to(room.code).emit('room:progress', {
      players: room.players.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        answeredCount: Object.values(p.answers).filter((v) => v !== null && v !== undefined)
          .length,
        submitted: p.submitted,
        connected: p.socketId !== null,
      })),
      totalQuestions: room.questions.length,
    });
  }

  // Throttle progress broadcasts to avoid flooding large 50-200 student rooms
  private scheduleProgressEmit(room: Room) {
    if (room.progressThrottleTimer) return;
    room.progressThrottleTimer = setTimeout(() => {
      room.progressThrottleTimer = undefined;
      this.emitProgress(room);
    }, 500);
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code.trim().replace(/\D/g, ''));
  }

  getRoomPreview(code: string) {
    const room = this.getRoom(code);
    if (!room || room.status === 'cancelled') return null;
    const creator = room.players.find((p) => p.isCreator);
    return {
      code: room.code,
      topicId: room.topicId,
      topicName: room.topicName,
      status: room.status,
      playerCount: room.players.length,
      maxPlayers: room.config.maxPlayers ?? MAX_PLAYERS_DEFAULT,
      creatorName: creator?.displayName ?? 'Host',
      config: room.config,
    };
  }

  getActiveRoomsSnapshot() {
    return Array.from(this.rooms.values())
      .filter((r) => r.status !== 'cancelled')
      .map((r) => ({
        code: r.code,
        topicName: r.topicName,
        status: r.status,
        playerCount: r.players.length,
        connectedCount: r.players.filter((p) => p.socketId !== null).length,
        maxPlayers: r.config.maxPlayers ?? MAX_PLAYERS_DEFAULT,
        creatorName: r.players.find((p) => p.isCreator)?.displayName ?? 'Host',
        players: r.players.map((p) => p.displayName).slice(0, 15),
        questionCount: r.config.questionCount,
        createdAt: r.createdAt,
      }));
  }

  createRoom(params: {
    socketId: string;
    displayName: string;
    topicId: string;
    config: QuizConfig;
  }): { room: PublicRoomState; playerId: string; sessionToken: string; creatorToken: string } {
    const topic = getTopicById(params.topicId);
    if (!topic) {
      throw new Error('Topic not found.');
    }

    const code = this.generateCode();
    const creatorToken = crypto.randomUUID();
    const sessionToken = crypto.randomUUID();
    const playerId = crypto.randomUUID();
    const now = new Date().toISOString();

    const cleanConfig: QuizConfig = {
      questionCount: Math.max(1, Math.min(50, Number(params.config.questionCount) || 10)),
      difficulty: params.config.difficulty || 'mixed',
      durationSec: Math.max(30, Math.min(3600, Number(params.config.durationSec) || 300)),
      negativeMarking: ([0, 0.25, 0.33, 0.5].includes(params.config.negativeMarking)
        ? params.config.negativeMarking
        : 0.25) as QuizConfig['negativeMarking'],
      speedBonus: Boolean(params.config.speedBonus),
      source: params.config.source || 'bank',
      maxPlayers: Math.max(
        2,
        Math.min(MAX_PLAYERS_LIMIT, Number(params.config.maxPlayers) || MAX_PLAYERS_DEFAULT)
      ),
    };

    const room: Room = {
      code,
      topicId: topic.id,
      topicName: topic.name,
      config: cleanConfig,
      status: 'lobby',
      creatorToken,
      players: [
        {
          id: playerId,
          sessionToken,
          socketId: params.socketId,
          displayName: params.displayName.trim().slice(0, 24) || 'Player 1',
          isCreator: true,
          ready: true,
          joinedAt: now,
          answers: {},
          submitted: false,
          submittedAt: null,
          disconnectedAt: null,
        },
      ],
      questions: [],
      usedQuestionIds: new Set<string>(),
      createdAt: now,
      startedAt: null,
      endsAt: null,
    };

    this.rooms.set(code, room);
    logActivity({
      eventType: 'room_create',
      actor: room.players[0].displayName,
      topicName: room.topicName,
      roomCode: code,
      details: `${cleanConfig.questionCount} Qs · max ${cleanConfig.maxPlayers} players`,
    });
    return {
      room: this.toPublicState(room),
      playerId,
      sessionToken,
      creatorToken,
    };
  }

  joinRoom(params: {
    socketId: string;
    code: string;
    displayName: string;
    sessionToken?: string;
  }): {
    room: PublicRoomState;
    playerId: string;
    sessionToken: string;
    creatorToken?: string;
    rejoined: boolean;
    activePayload?: {
      questions: ReturnType<typeof stripAnswers>;
      endsAt: number;
      answers: Record<string, number | null>;
      submitted: boolean;
      config: QuizConfig;
    };
    lastResult?: MatchResultPayload;
  } {
    const room = this.getRoom(params.code);
    if (!room) {
      throw new Error('Room code not found. Double-check the 6-digit private code.');
    }
    if (room.status === 'cancelled') {
      throw new Error('This room was closed by its creator.');
    }

    // Attempt reconnect via sessionToken
    if (params.sessionToken) {
      const existing = room.players.find((p) => p.sessionToken === params.sessionToken);
      if (existing) {
        existing.socketId = params.socketId;
        existing.disconnectedAt = null;
        this.emitRoomState(room);
        if (room.status === 'in_progress') {
          this.emitProgress(room);
        }
        return {
          room: this.toPublicState(room),
          playerId: existing.id,
          sessionToken: existing.sessionToken,
          creatorToken: existing.isCreator ? room.creatorToken : undefined,
          rejoined: true,
          activePayload:
            room.status === 'in_progress' && room.endsAt
              ? {
                  questions: stripAnswers(room.questions),
                  endsAt: room.endsAt,
                  answers: existing.answers,
                  submitted: existing.submitted,
                  config: room.config,
                }
              : undefined,
          lastResult: room.status === 'finished' ? room.lastResult : undefined,
        };
      }
    }

    if (room.status !== 'lobby') {
      throw new Error('This match has already started.');
    }

    const maxPlayers = room.config.maxPlayers ?? MAX_PLAYERS_DEFAULT;
    if (room.players.length >= maxPlayers) {
      throw new Error(`Room is full (maximum ${maxPlayers} players).`);
    }

    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomUUID();
    const cleanName = params.displayName.trim().slice(0, 24) || `Player ${room.players.length + 1}`;

    room.players.push({
      id: playerId,
      sessionToken,
      socketId: params.socketId,
      displayName: cleanName,
      isCreator: false,
      ready: false,
      joinedAt: new Date().toISOString(),
      answers: {},
      submitted: false,
      submittedAt: null,
      disconnectedAt: null,
    });

    this.emitRoomState(room);
    logActivity({
      eventType: 'room_join',
      actor: cleanName,
      topicName: room.topicName,
      roomCode: room.code,
      details: `${room.players.length}/${maxPlayers} in room`,
    });
    return {
      room: this.toPublicState(room),
      playerId,
      sessionToken,
      rejoined: false,
    };
  }

  toggleReady(params: { socketId: string; code: string }) {
    const room = this.getRoom(params.code);
    if (!room || room.status !== 'lobby') return;
    const player = room.players.find((p) => p.socketId === params.socketId);
    if (!player) return;
    player.ready = !player.ready;
    this.emitRoomState(room);
  }

  updateRoomConfig(params: {
    code: string;
    creatorToken: string;
    config: Partial<QuizConfig>;
  }) {
    const room = this.getRoom(params.code);
    if (!room) throw new Error('Room not found.');
    if (room.creatorToken !== params.creatorToken) {
      throw new Error('Only the room creator can change quiz settings.');
    }
    if (room.status !== 'lobby') {
      throw new Error('Cannot change settings after the quiz starts.');
    }
    const next = { ...room.config, ...params.config };
    room.config = {
      questionCount: Math.max(1, Math.min(50, Number(next.questionCount) || 10)),
      difficulty: next.difficulty || 'mixed',
      durationSec: Math.max(30, Math.min(3600, Number(next.durationSec) || 300)),
      negativeMarking: ([0, 0.25, 0.33, 0.5].includes(next.negativeMarking)
        ? next.negativeMarking
        : 0.25) as QuizConfig['negativeMarking'],
      speedBonus: Boolean(next.speedBonus),
      source: 'bank',
      maxPlayers: Math.max(
        2,
        Math.min(MAX_PLAYERS_LIMIT, Number(next.maxPlayers) || MAX_PLAYERS_DEFAULT)
      ),
    };
    this.emitRoomState(room);
  }

  sendReaction(params: { socketId: string; code: string; emoji: string }) {
    const room = this.getRoom(params.code);
    if (!room) return;
    const player = room.players.find((p) => p.socketId === params.socketId);
    if (!player) return;
    const allowed = ['👋', '🔥', '💪', '😂', '🚀', '🎯'];
    if (!allowed.includes(params.emoji)) return;
    this.io?.to(room.code).emit('room:reaction', {
      playerId: player.id,
      displayName: player.displayName,
      emoji: params.emoji,
      ts: Date.now(),
    });
  }

  kickPlayer(params: { code: string; creatorToken: string; targetPlayerId: string }) {
    const room = this.getRoom(params.code);
    if (!room) throw new Error('Room not found.');
    if (room.creatorToken !== params.creatorToken) {
      throw new Error('Only the room creator can remove players.');
    }
    if (room.status !== 'lobby') {
      throw new Error('Cannot remove players after the quiz starts.');
    }
    const target = room.players.find((p) => p.id === params.targetPlayerId);
    if (!target || target.isCreator) return;

    room.players = room.players.filter((p) => p.id !== params.targetPlayerId);
    if (target.socketId) {
      this.io?.to(target.socketId).emit('room:kicked', {
        message: 'You were removed from the room by the creator.',
      });
    }
    this.emitRoomState(room);
  }

  async startRoom(params: { code: string; creatorToken: string }) {
    const room = this.getRoom(params.code);
    if (!room) throw new Error('Room not found.');
    if (room.creatorToken !== params.creatorToken) {
      throw new Error('Only the room creator has access to start the match.');
    }
    if (room.status !== 'lobby') {
      throw new Error('Match is already starting or in progress.');
    }

    const { questions, note, exhaustedPool } = await selectQuizQuestions(
      room.topicId,
      room.config,
      Array.from(room.usedQuestionIds)
    );
    if (exhaustedPool) {
      room.usedQuestionIds.clear();
    }
    questions.forEach((q) => room.usedQuestionIds.add(q.id));
    room.questions = questions;
    room.note = note;
    room.status = 'countdown';
    logActivity({
      eventType: 'room_start',
      actor: room.players.find((p) => p.isCreator)?.displayName ?? 'Creator',
      topicName: room.topicName,
      roomCode: room.code,
      details: `${room.players.length} players · ${questions.length} Qs`,
    });
    room.players.forEach((p) => {
      p.ready = p.isCreator;
      p.answers = {};
      p.submitted = false;
      p.submittedAt = null;
    });
    this.emitRoomState(room);

    let secondsLeft = 3;
    this.io?.to(room.code).emit('room:countdown', { secondsLeft });

    if (room.countdownTimer) clearInterval(room.countdownTimer);
    room.countdownTimer = setInterval(() => {
      secondsLeft -= 1;
      if (secondsLeft > 0) {
        this.io?.to(room.code).emit('room:countdown', { secondsLeft });
      } else {
        if (room.countdownTimer) {
          clearInterval(room.countdownTimer);
          room.countdownTimer = undefined;
        }
        this.beginQuiz(room);
      }
    }, 1000);
  }

  private beginQuiz(room: Room) {
    const now = Date.now();
    room.status = 'in_progress';
    room.startedAt = now;
    room.endsAt = now + room.config.durationSec * 1000;

    this.emitRoomState(room);
    this.io?.to(room.code).emit('room:started', {
      questions: stripAnswers(room.questions),
      endsAt: room.endsAt,
      config: room.config,
      topicName: room.topicName,
      note: room.note,
    });
    this.emitProgress(room);

    if (room.matchTimer) clearTimeout(room.matchTimer);
    room.matchTimer = setTimeout(() => {
      this.finishRoom(room);
    }, room.config.durationSec * 1000 + 400);
  }

  recordAnswer(params: {
    socketId: string;
    code: string;
    questionId: string;
    selectedIndex: number | null;
  }) {
    const room = this.getRoom(params.code);
    if (!room || room.status !== 'in_progress') return;
    const player = room.players.find((p) => p.socketId === params.socketId);
    if (!player || player.submitted) return;

    const validQuestion = room.questions.some((q) => q.id === params.questionId);
    if (!validQuestion) return;

    if (
      params.selectedIndex === null ||
      (params.selectedIndex >= 0 && params.selectedIndex <= 3)
    ) {
      player.answers[params.questionId] = params.selectedIndex;
      this.scheduleProgressEmit(room);
    }
  }

  submitPlayer(params: { socketId: string; code: string }) {
    const room = this.getRoom(params.code);
    if (!room || room.status !== 'in_progress') return;
    const player = room.players.find((p) => p.socketId === params.socketId);
    if (!player || player.submitted) return;

    player.submitted = true;
    player.submittedAt = Date.now();
    this.emitProgress(room);

    const allDone = room.players.every((p) => p.submitted);
    if (allDone) {
      this.finishRoom(room);
    }
  }

  private finishRoom(room: Room) {
    if (room.status === 'finished') return;
    if (room.matchTimer) {
      clearTimeout(room.matchTimer);
      room.matchTimer = undefined;
    }
    if (room.progressThrottleTimer) {
      clearTimeout(room.progressThrottleTimer);
      room.progressThrottleTimer = undefined;
    }

    const now = Date.now();
    const startedAt = room.startedAt ?? now;
    room.status = 'finished';

    const { leaderboard, reviewByPlayer } = scoreMatch(
      room.questions,
      room.players.map((p) => {
        const endTs = p.submittedAt ?? Math.min(now, room.endsAt ?? now);
        const timeTakenSec = Math.max(1, (endTs - startedAt) / 1000);
        return {
          playerId: p.id,
          displayName: p.displayName,
          isCreator: p.isCreator,
          answers: p.answers,
          timeTakenSec,
        };
      }),
      room.config
    );

    const matchId = crypto.randomUUID();
    const endedAtIso = new Date(now).toISOString();

    const result: MatchResultPayload = {
      matchId,
      roomCode: room.code,
      topicName: room.topicName,
      mode: 'multiplayer',
      config: room.config,
      leaderboard,
      reviewByPlayer,
      endedAt: endedAtIso,
    };

    room.lastResult = result;

    try {
      saveMatchHistory({
        id: matchId,
        roomCode: room.code,
        topicId: room.topicId,
        mode: 'multiplayer',
        configJson: JSON.stringify(room.config),
        startedAt: new Date(startedAt).toISOString(),
        endedAt: endedAtIso,
        players: leaderboard.map((row) => ({
          displayName: row.displayName,
          isCreator: row.isCreator,
          correctCount: row.correctCount,
          wrongCount: row.wrongCount,
          skippedCount: row.skippedCount,
          timeTakenSec: row.timeTakenSec,
          totalScore: row.totalScore,
          rank: row.rank,
        })),
      });
    } catch (err) {
      console.error('[RoomManager] Failed to save match history:', err);
    }

    this.emitRoomState(room);
    logActivity({
      eventType: 'room_finish',
      actor: leaderboard[0]?.displayName ?? 'Winner',
      topicName: room.topicName,
      roomCode: room.code,
      details: `${leaderboard.length} players · Winner: ${leaderboard[0]?.displayName ?? '-'} (${leaderboard[0]?.totalScore ?? 0} pts)`,
    });
    this.io?.to(room.code).emit('room:finished', result);
  }

  rematch(params: { code: string; creatorToken: string }) {
    const room = this.getRoom(params.code);
    if (!room) throw new Error('Room not found.');
    if (room.creatorToken !== params.creatorToken) {
      throw new Error('Only the room creator can start a rematch.');
    }
    if (room.countdownTimer) clearInterval(room.countdownTimer);
    if (room.matchTimer) clearTimeout(room.matchTimer);

    room.status = 'lobby';
    room.questions = [];
    room.note = undefined;
    room.startedAt = null;
    room.endsAt = null;
    room.lastResult = undefined;
    room.players = room.players.filter((p) => p.socketId !== null);
    room.players.forEach((p) => {
      p.ready = p.isCreator;
      p.answers = {};
      p.submitted = false;
      p.submittedAt = null;
    });
    this.emitRoomState(room);
  }

  leaveRoom(socketId: string, code: string) {
    const room = this.getRoom(code);
    if (!room) return;
    const player = room.players.find((p) => p.socketId === socketId);
    if (!player) return;

    if (room.status === 'lobby') {
      if (player.isCreator) {
        room.status = 'cancelled';
        this.io?.to(room.code).emit('room:cancelled', {
          message: 'The room creator left and closed the lobby.',
        });
        this.rooms.delete(room.code);
        return;
      }
      room.players = room.players.filter((p) => p.id !== player.id);
      this.emitRoomState(room);
    } else {
      player.socketId = null;
      player.disconnectedAt = Date.now();
      this.emitRoomState(room);
    }
  }

  handleDisconnect(socketId: string) {
    for (const room of this.rooms.values()) {
      const player = room.players.find((p) => p.socketId === socketId);
      if (!player) continue;

      player.socketId = null;
      player.disconnectedAt = Date.now();
      this.emitRoomState(room);
      if (room.status === 'in_progress') {
        this.emitProgress(room);
      }

      // Give reconnecting players 30 seconds grace in lobby before removal/cancel
      if (room.status === 'lobby') {
        setTimeout(() => {
          const currentRoom = this.rooms.get(room.code);
          if (!currentRoom || currentRoom.status !== 'lobby') return;
          const currentPlayer = currentRoom.players.find((p) => p.id === player.id);
          if (!currentPlayer || currentPlayer.socketId !== null) return;

          if (currentPlayer.isCreator) {
            currentRoom.status = 'cancelled';
            this.io?.to(currentRoom.code).emit('room:cancelled', {
              message: 'The room creator disconnected and the lobby closed.',
            });
            this.rooms.delete(currentRoom.code);
          } else {
            currentRoom.players = currentRoom.players.filter((p) => p.id !== player.id);
            this.emitRoomState(currentRoom);
          }
        }, 30_000);
      }
    }
  }
}

export const roomManager = new RoomManager();
