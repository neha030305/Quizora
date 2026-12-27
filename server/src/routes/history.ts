import { Router } from 'express';
import { getHistorySummary } from '../db.js';

export const historyRouter = Router();

historyRouter.get('/', (req, res) => {
  const playerName =
    typeof req.query.playerName === 'string' ? req.query.playerName.trim() : undefined;
  const topicId =
    typeof req.query.topicId === 'string' ? req.query.topicId.trim() : undefined;

  const summary = getHistorySummary({
    playerName: playerName || undefined,
    topicId: topicId && topicId !== 'all' ? topicId : undefined,
  });
  res.json(summary);
});
