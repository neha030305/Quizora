export type Difficulty = 'easy' | 'medium' | 'hard' | 'mixed';
export type QuestionSource = 'bank' | 'opentdb' | 'ai' | 'mixed';
export type NegativeMarking = 0 | 0.25 | 0.33 | 0.5;
export type RoomStatus = 'lobby' | 'countdown' | 'in_progress' | 'finished' | 'cancelled';

export interface Topic {
  id: string;
  name: string;
  slug: string;
  icon: string;
  color: string;
  description: string;
  otdbCategoryId: number | null;
  isMixed: boolean;
  parentId: string | null;
  questionCount: number;
  difficultyBreakdown?: {
    easy: number;
    medium: number;
    hard: number;
  };
  subtopics?: Topic[];
  createdAt: string;
}

export interface HistoryAttempt {
  id: string;
  matchId: string;
  roomCode: string | null;
  topicId: string;
  topicName: string;
  mode: 'solo' | 'multiplayer';
  displayName: string;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  totalQuestions: number;
  accuracyPct: number;
  timeTakenSec: number;
  totalScore: number;
  rank: number;
  totalPlayers: number;
  endedAt: string;
  scoreDelta: number | null;
  accuracyDelta: number | null;
}

export interface HistorySummary {
  totalTests: number;
  avgAccuracyPct: number;
  avgScore: number;
  bestScore: number;
  latestScore: number | null;
  previousScore: number | null;
  scoreDeltaVsPrev: number | null;
  overallAccuracyDelta: number | null;
  overallScoreDelta: number | null;
  trend: 'improved' | 'declined' | 'steady' | 'new';
  byTopic: Array<{
    topicId: string;
    topicName: string;
    attempts: number;
    firstAccuracy: number;
    latestAccuracy: number;
    accuracyDelta: number;
    firstScore: number;
    latestScore: number;
    scoreDelta: number;
    bestScore: number;
  }>;
  attempts: HistoryAttempt[];
}

export interface QuestionRecord {
  id: string;
  topicId: string;
  topicName?: string;
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  source: 'bank' | 'opentdb' | 'ai';
  createdAt: string;
}

export interface PublicQuestion {
  id: string;
  topicId: string;
  topicName?: string;
  questionText: string;
  options: [string, string, string, string];
  difficulty: 'easy' | 'medium' | 'hard';
  source: 'bank' | 'opentdb' | 'ai';
}

export interface QuizConfig {
  questionCount: number;
  difficulty: Difficulty;
  durationSec: number;
  negativeMarking: NegativeMarking;
  speedBonus: boolean;
  source: QuestionSource;
  maxPlayers?: number;
}

export interface PlayerScoreRow {
  playerId: string;
  displayName: string;
  isCreator: boolean;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  totalQuestions: number;
  accuracyPct: number;
  timeTakenSec: number;
  baseScore: number;
  negativePenalty: number;
  speedBonus: number;
  totalScore: number;
  examScore: number;
  rank: number;
}

export interface AnswerReviewItem {
  questionId: string;
  topicName?: string;
  questionText: string;
  options: [string, string, string, string];
  difficulty: 'easy' | 'medium' | 'hard';
  source: 'bank' | 'opentdb' | 'ai';
  correctIndex: number;
  selectedIndex: number | null;
  status: 'correct' | 'wrong' | 'skipped';
  explanation: string;
}

export interface MatchResultPayload {
  matchId: string;
  roomCode?: string;
  topicName: string;
  mode: 'solo' | 'multiplayer';
  config: QuizConfig;
  leaderboard: PlayerScoreRow[];
  reviewByPlayer: Record<string, AnswerReviewItem[]>;
  endedAt: string;
}

export interface RoomPlayerSummary {
  id: string;
  displayName: string;
  isCreator: boolean;
  ready?: boolean;
  connected: boolean;
  answeredCount: number;
  submitted: boolean;
}

export interface PublicRoomState {
  code: string;
  topicId: string;
  topicName: string;
  config: QuizConfig;
  status: RoomStatus;
  note?: string;
  players: RoomPlayerSummary[];
  totalQuestions: number;
  endsAt: number | null;
  maxPlayers: number;
}

export interface SystemStatus {
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  aiEnabled: boolean;
  adminPinRequired: boolean;
  accessRequired?: boolean;
}

export interface AccessCodeRecord {
  id: string;
  code: string;
  label: string;
  maxUses: number | null;
  usedCount: number;
  active: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export type BrandAccent =
  | 'indigo'
  | 'emerald'
  | 'rose'
  | 'amber'
  | 'sky'
  | 'violet'
  | 'monochrome'
  | 'custom';

export interface BrandingConfig {
  appName: string;
  tagline: string;
  logoUrl: string;
  accent: BrandAccent;
  customHex: string;
  contactNote: string;
}

export type ActivityEventType =
  | 'site_visit'
  | 'code_redeemed'
  | 'solo_start'
  | 'solo_finish'
  | 'room_create'
  | 'room_join'
  | 'room_start'
  | 'room_finish';

export interface ActivityLogRecord {
  id: string;
  eventType: ActivityEventType;
  actor: string;
  topicName: string;
  roomCode: string;
  details: string;
  createdAt: string;
}

export interface ActiveRoomSnapshot {
  code: string;
  topicName: string;
  status: RoomStatus;
  playerCount: number;
  connectedCount: number;
  maxPlayers: number;
  creatorName: string;
  players: string[];
  questionCount: number;
  createdAt: string;
}

export interface ActivityOverview {
  activeRooms: ActiveRoomSnapshot[];
  counts: Record<string, number>;
  logs: ActivityLogRecord[];
  adminPinRequired: boolean;
}
