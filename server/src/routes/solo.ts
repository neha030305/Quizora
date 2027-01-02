import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getTopicById, logActivity, saveMatchHistory } from '../db.js';
import { selectQuizQuestions, stripAnswers } from '../services/questionService.js';
import { scoreMatch } from '../services/scoring.js';
import { QuestionRecord, QuizConfig } from '../types.js';

interface SoloSession {
  id: string;
  displayName: string;
  topicId: string;
  topicName: string;
  config: QuizConfig;
  questions: QuestionRecord[];
  startedAt: number;
  endsAt: number;
}

const soloSessions = new Map<string, SoloSession>();

export const soloRouter = Router();

const startSchema = z.object({
  displayName: z.string().min(1).max(24).default('Player'),
  topicId: z.string().min(1),
  config: z.object({
    questionCount: z.number().int().min(1).max(50).default(10),
    difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
    durationSec: z.number().int().min(30).max(3600).default(300),
    negativeMarking: z.union([
      z.literal(0),
      z.literal(0.25),
      z.literal(0.33),
      z.literal(0.5),
    ]).default(0.25),
    speedBonus: z.boolean().default(true),
    source: z.enum(['bank', 'opentdb', 'ai', 'mixed']).default('bank'),
  }),
  excludeIds: z.array(z.string()).max(2000).optional(),
});

soloRouter.post('/start', async (req, res) => {
  const parsed = startSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid solo quiz settings.', details: parsed.error.flatten() });
    return;
  }

  const topic = getTopicById(parsed.data.topicId);
  if (!topic) {
    res.status(404).json({ error: 'Topic not found.' });
    return;
  }

  try {
    const { questions, note, exhaustedPool } = await selectQuizQuestions(
      topic.id,
      parsed.data.config,
      parsed.data.excludeIds ?? []
    );
    const id = crypto.randomUUID();
    const now = Date.now();
    const endsAt = now + parsed.data.config.durationSec * 1000;

    soloSessions.set(id, {
      id,
      displayName: parsed.data.displayName.trim() || 'Player',
      topicId: topic.id,
      topicName: topic.name,
      config: parsed.data.config,
      questions,
      startedAt: now,
      endsAt,
    });

    logActivity({
      eventType: 'solo_start',
      actor: parsed.data.displayName.trim() || 'Player',
      topicName: topic.name,
      details: `${questions.length} Qs · ${parsed.data.config.difficulty}`,
    });

    res.json({
      sessionId: id,
      topicName: topic.name,
      config: parsed.data.config,
      questions: stripAnswers(questions),
      endsAt,
      note,
      exhaustedPool: Boolean(exhaustedPool),
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

soloRouter.post('/submit', (req, res) => {
  const schema = z.object({
    sessionId: z.string().min(1),
    answers: z.record(z.string(), z.number().int().min(0).max(3).nullable()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid submission payload.' });
    return;
  }

  const session = soloSessions.get(parsed.data.sessionId);
  if (!session) {
    res.status(404).json({ error: 'Solo session expired or not found.' });
    return;
  }

  const now = Date.now();
  const timeTakenSec = Math.max(
    1,
    Math.min(session.config.durationSec, (now - session.startedAt) / 1000)
  );
  const playerId = 'solo-player';

  const { leaderboard, reviewByPlayer } = scoreMatch(
    session.questions,
    [
      {
        playerId,
        displayName: session.displayName,
        isCreator: true,
        answers: parsed.data.answers,
        timeTakenSec,
      },
    ],
    session.config
  );

  const endedAtIso = new Date(now).toISOString();
  try {
    saveMatchHistory({
      id: session.id,
      topicId: session.topicId,
      mode: 'solo',
      configJson: JSON.stringify(session.config),
      startedAt: new Date(session.startedAt).toISOString(),
      endedAt: endedAtIso,
      players: leaderboard.map((row) => ({
        displayName: row.displayName,
        isCreator: true,
        correctCount: row.correctCount,
        wrongCount: row.wrongCount,
        skippedCount: row.skippedCount,
        timeTakenSec: row.timeTakenSec,
        totalScore: row.totalScore,
        rank: 1,
      })),
    });
  } catch (err) {
    console.error('[Solo] Failed to persist match:', err);
  }

  soloSessions.delete(session.id);

  const row = leaderboard[0];
  if (row) {
    logActivity({
      eventType: 'solo_finish',
      actor: row.displayName,
      topicName: session.topicName,
      details: `Score ${row.totalScore} (${row.correctCount}/${row.totalQuestions}, ${row.accuracyPct}%)`,
    });
  }

  res.json({
    matchId: session.id,
    topicName: session.topicName,
    mode: 'solo',
    config: session.config,
    leaderboard,
    reviewByPlayer,
    endedAt: endedAtIso,
  });
});
