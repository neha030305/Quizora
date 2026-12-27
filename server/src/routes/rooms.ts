import { Router } from 'express';
import { roomManager } from '../services/roomManager.js';

export const roomsRouter = Router();

roomsRouter.get('/:code', (req, res) => {
  const preview = roomManager.getRoomPreview(req.params.code);
  if (!preview) {
    res.status(404).json({ error: 'Room code not found or already closed.' });
    return;
  }
  res.json({ room: preview });
});
