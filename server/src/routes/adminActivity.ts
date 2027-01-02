import { Router } from 'express';
import type { Request } from 'express';
import { z } from 'zod';
import { clearActivityLogs, getActivityLogs, logActivity } from '../db.js';
import { roomManager } from '../services/roomManager.js';

export const adminActivityRouter = Router();

function checkAdminPin(req: Request): boolean {
  const expected = process.env.ADMIN_PIN?.trim();
  if (!expected) return true;
  const provided = req.headers['x-admin-pin'];
  return String(provided ?? '').trim() === expected;
}

// Public lightweight beacon called once per browser session (ignores /admin visits client-side)
adminActivityRouter.post('/visit', (req, res) => {
  const parsed = z
    .object({
      page: z.string().max(120).optional(),
      playerName: z.string().max(40).optional(),
      referrer: z.string().max(160).optional(),
    })
    .safeParse(req.body ?? {});

  if (parsed.success) {
    const page = parsed.data.page || '/';
    if (!page.startsWith('/admin')) {
      logActivity({
        eventType: 'site_visit',
        actor: parsed.data.playerName || 'Visitor',
        details: `Opened ${page}${parsed.data.referrer ? ` (from ${parsed.data.referrer})` : ''}`,
      });
    }
  }
  res.json({ ok: true });
});

// STRICTLY OWNER-ONLY — requires ADMIN_PIN header when configured
adminActivityRouter.get('/overview', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Owner PIN required to view live activity.' });
    return;
  }
  const { logs, counts } = getActivityLogs(150);
  const activeRooms = roomManager.getActiveRoomsSnapshot();
  res.json({
    activeRooms,
    counts,
    logs,
    adminPinRequired: Boolean(process.env.ADMIN_PIN?.trim()),
  });
});

adminActivityRouter.delete('/logs', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Owner PIN required.' });
    return;
  }
  clearActivityLogs();
  res.json({ ok: true });
});
