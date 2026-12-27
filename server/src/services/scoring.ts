import {
  AnswerReviewItem,
  PlayerScoreRow,
  QuestionRecord,
  QuizConfig,
} from '../types.js';

export const BASE_POINTS_PER_QUESTION = 10;

export function roundTo(num: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(num * factor) / factor;
}

export interface PlayerSubmissionInput {
  playerId: string;
  displayName: string;
  isCreator: boolean;
  answers: Record<string, number | null>;
  timeTakenSec: number;
}

export function scoreMatch(
  questions: QuestionRecord[],
  players: PlayerSubmissionInput[],
  config: QuizConfig
): {
  leaderboard: PlayerScoreRow[];
  reviewByPlayer: Record<string, AnswerReviewItem[]>;
} {
  const reviewByPlayer: Record<string, AnswerReviewItem[]> = {};
  const totalQuestions = questions.length;
  const totalDuration = Math.max(1, config.durationSec);

  const rows: PlayerScoreRow[] = players.map((player) => {
    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;

    const review: AnswerReviewItem[] = questions.map((q) => {
      const raw = player.answers[q.id];
      const selectedIndex =
        typeof raw === 'number' && raw >= 0 && raw <= 3 ? raw : null;

      let status: 'correct' | 'wrong' | 'skipped';
      if (selectedIndex === null) {
        status = 'skipped';
        skippedCount += 1;
      } else if (selectedIndex === q.correctIndex) {
        status = 'correct';
        correctCount += 1;
      } else {
        status = 'wrong';
        wrongCount += 1;
      }

      return {
        questionId: q.id,
        topicName: q.topicName,
        questionText: q.questionText,
        options: q.options,
        difficulty: q.difficulty,
        source: q.source,
        correctIndex: q.correctIndex,
        selectedIndex,
        status,
        explanation: q.explanation,
      };
    });

    reviewByPlayer[player.playerId] = review;

    const attempted = correctCount + wrongCount;
    const accuracyPct =
      attempted > 0 ? roundTo((correctCount / attempted) * 100, 1) : 0;

    const clampedTime = roundTo(
      Math.max(0, Math.min(totalDuration, player.timeTakenSec)),
      1
    );

    const baseScore = roundTo(correctCount * BASE_POINTS_PER_QUESTION, 2);
    const negativePenalty = roundTo(
      wrongCount * BASE_POINTS_PER_QUESTION * config.negativeMarking,
      2
    );

    // Speed bonus rewards faster accurate completions; never applies to wrong answers.
    const remainingRatio = Math.max(0, (totalDuration - clampedTime) / totalDuration);
    const speedBonus =
      config.speedBonus && correctCount > 0
        ? roundTo(correctCount * 2 * remainingRatio, 1)
        : 0;

    const totalScore = roundTo(baseScore - negativePenalty + speedBonus, 2);
    // Exam-style score (+1 for right, -N for wrong)
    const examScore = roundTo(correctCount - wrongCount * config.negativeMarking, 2);

    return {
      playerId: player.playerId,
      displayName: player.displayName,
      isCreator: player.isCreator,
      correctCount,
      wrongCount,
      skippedCount,
      totalQuestions,
      accuracyPct,
      timeTakenSec: clampedTime,
      baseScore,
      negativePenalty,
      speedBonus,
      totalScore,
      examScore,
      rank: 0,
    };
  });

  // Tie-breakers: 1) Higher Total Score, 2) Higher Accuracy %, 3) Lower Time Taken
  rows.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.accuracyPct !== a.accuracyPct) return b.accuracyPct - a.accuracyPct;
    if (a.timeTakenSec !== b.timeTakenSec) return a.timeTakenSec - b.timeTakenSec;
    return a.displayName.localeCompare(b.displayName);
  });

  rows.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  return { leaderboard: rows, reviewByPlayer };
}
