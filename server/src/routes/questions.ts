import { Router } from 'express';
import { z } from 'zod';
import {
  createQuestion,
  createQuestionsBulk,
  deleteQuestion,
  listQuestions,
  updateQuestion,
} from '../db.js';
import {
  fetchFromOpenTriviaDb,
  generateWithAi,
} from '../services/questionService.js';

export const questionsRouter = Router();

function checkAdminPin(req: { headers: Record<string, string | string[] | undefined> }): boolean {
  const expected = process.env.ADMIN_PIN?.trim();
  if (!expected) return true;
  const provided = req.headers['x-admin-pin'];
  return String(provided ?? '').trim() === expected;
}

const questionSchema = z.object({
  topicId: z.string().min(1),
  questionText: z.string().min(5).max(600),
  options: z.tuple([
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
    z.string().min(1),
  ]),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().max(1000).optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  source: z.enum(['bank', 'opentdb', 'ai']).optional(),
});

questionsRouter.get('/', (req, res) => {
  const topicId = typeof req.query.topicId === 'string' ? req.query.topicId : undefined;
  const difficulty =
    typeof req.query.difficulty === 'string' ? req.query.difficulty : undefined;
  const source = typeof req.query.source === 'string' ? req.query.source : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  res.json({ questions: listQuestions({ topicId, difficulty, source, search }) });
});

questionsRouter.post('/', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const parsed = questionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid question payload.', details: parsed.error.flatten() });
    return;
  }
  const question = createQuestion(parsed.data);
  res.status(201).json({ question });
});

questionsRouter.post('/bulk', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const parsed = z.array(questionSchema).min(1).max(200).safeParse(req.body?.questions ?? req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected an array of valid questions.', details: parsed.error.flatten() });
    return;
  }
  const inserted = createQuestionsBulk(parsed.data);
  res.status(201).json({ inserted });
});

questionsRouter.put('/:id', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const parsed = questionSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload.' });
    return;
  }
  const question = updateQuestion(req.params.id, parsed.data);
  if (!question) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  res.json({ question });
});

questionsRouter.delete('/:id', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  deleteQuestion(req.params.id);
  res.json({ ok: true });
});

questionsRouter.post('/generate', async (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const schema = z.object({
    provider: z.enum(['opentdb', 'ai']),
    topicId: z.string().min(1),
    topicName: z.string().optional(),
    count: z.number().int().min(1).max(20).default(5),
    difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
    saveToBank: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid generate parameters.' });
    return;
  }

  try {
    const questions =
      parsed.data.provider === 'opentdb'
        ? await fetchFromOpenTriviaDb(parsed.data)
        : await generateWithAi(parsed.data);
    res.json({
      questions,
      saved: parsed.data.saveToBank,
      count: questions.length,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});
