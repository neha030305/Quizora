import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  createAccessCode,
  deleteAccessCode,
  listAccessCodes,
  logActivity,
  redeemAccessCode,
  setAccessCodeActive,
  validateAccessToken,
} from '../db.js';

export const accessRouter = Router();

export function isAccessRequired(): boolean {
  return process.env.ACCESS_REQUIRED?.trim().toLowerCase() === 'true';
}

function checkAdminPin(req: Request): boolean {
  const expected = process.env.ADMIN_PIN?.trim();
  if (!expected) return true;
  const provided = req.headers['x-admin-pin'];
  return String(provided ?? '').trim() === expected;
}

export function requireAccessMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!isAccessRequired()) {
    next();
    return;
  }
  // Allow Admin PIN owners through directly
  const expectedPin = process.env.ADMIN_PIN?.trim();
  const providedPin = req.headers['x-admin-pin'];
  if (expectedPin && String(providedPin ?? '').trim() === expectedPin) {
    next();
    return;
  }
  const token =
    typeof req.headers['x-access-token'] === 'string' ? req.headers['x-access-token'] : undefined;
  const check = validateAccessToken(token);
  if (!check.valid) {
    res.status(401).json({
      error: 'Access approval required. Please enter a valid invite code.',
      accessRequired: true,
    });
    return;
  }
  next();
}

accessRouter.get('/status', (req, res) => {
  const required = isAccessRequired();
  if (!required) {
    res.json({ required: false, unlocked: true });
    return;
  }
  const token =
    typeof req.headers['x-access-token'] === 'string' ? req.headers['x-access-token'] : undefined;
  const check = validateAccessToken(token);
  res.json({ required: true, unlocked: check.valid, label: check.label });
});

accessRouter.post('/verify', (req, res) => {
  const parsed = z.object({ code: z.string().min(3).max(60) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid access code.' });
    return;
  }
  try {
    const session = redeemAccessCode(parsed.data.code);
    logActivity({
      eventType: 'code_redeemed',
      actor: session.label,
      details: `Unlocked with code ${parsed.data.code.trim().toUpperCase()}`,
    });
    res.json({ ok: true, token: session.token, label: session.label });
  } catch (err) {
    res.status(403).json({ error: (err as Error).message });
  }
});

// Admin endpoints to generate, list, revoke, or delete client access codes
accessRouter.get('/codes', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  res.json({ codes: listAccessCodes(), accessRequired: isAccessRequired() });
});

accessRouter.post('/codes', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const schema = z.object({
    label: z.string().min(1).max(80),
    customCode: z.string().max(40).optional(),
    maxUses: z.number().int().positive().max(10000).nullable().optional(),
    expiresInDays: z.number().int().positive().max(3650).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid access code settings.' });
    return;
  }
  try {
    const record = createAccessCode(parsed.data);
    res.status(201).json({ code: record });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

accessRouter.patch('/codes/:id', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const parsed = z.object({ active: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Expected { active: boolean }.' });
    return;
  }
  const updated = setAccessCodeActive(req.params.id, parsed.data.active);
  if (!updated) {
    res.status(404).json({ error: 'Access code not found.' });
    return;
  }
  res.json({ code: updated });
});

accessRouter.delete('/codes/:id', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  deleteAccessCode(req.params.id);
  res.json({ ok: true });
});
