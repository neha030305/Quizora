import { Router } from 'express';
import { z } from 'zod';
import { createTopic, deleteTopic, getTopicById, listTopics, updateTopic } from '../db.js';

export const topicsRouter = Router();

function checkAdminPin(req: { headers: Record<string, string | string[] | undefined> }): boolean {
  const expected = process.env.ADMIN_PIN?.trim();
  if (!expected) return true;
  const provided = req.headers['x-admin-pin'];
  return String(provided ?? '').trim() === expected;
}

const topicSchema = z.object({
  name: z.string().min(2).max(60),
  icon: z.string().min(1).max(40).optional(),
  color: z.string().min(1).max(30).optional(),
  description: z.string().max(240).optional(),
  otdbCategoryId: z.number().int().positive().nullable().optional(),
});

topicsRouter.get('/', (req, res) => {
  const includeSubtopics = req.query.includeSubtopics === 'true';
  res.json({ topics: listTopics({ includeSubtopics }) });
});

topicsRouter.get('/:id', (req, res) => {
  const topic = getTopicById(req.params.id);
  if (!topic) {
    res.status(404).json({ error: 'Topic not found.' });
    return;
  }
  res.json({ topic });
});

topicsRouter.post('/', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const parsed = topicSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid topic payload.', details: parsed.error.flatten() });
    return;
  }
  const topic = createTopic(parsed.data);
  res.status(201).json({ topic });
});

topicsRouter.put('/:id', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const parsed = topicSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid topic update payload.' });
    return;
  }
  const updated = updateTopic(req.params.id, parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'Topic not found.' });
    return;
  }
  res.json({ topic: updated });
});

topicsRouter.delete('/:id', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const ok = deleteTopic(req.params.id);
  if (!ok) {
    res.status(400).json({ error: 'Topic cannot be deleted (not found or Mixed block).' });
    return;
  }
  res.json({ ok: true });
});
