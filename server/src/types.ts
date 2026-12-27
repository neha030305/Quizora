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
