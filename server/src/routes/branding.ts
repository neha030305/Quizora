import { Router } from 'express';
import type { Request } from 'express';
import { z } from 'zod';
import { getBranding, resetBranding, updateBranding } from '../db.js';

export const brandingRouter = Router();

function checkAdminPin(req: Request): boolean {
  const expected = process.env.ADMIN_PIN?.trim();
  if (!expected) return true;
  const provided = req.headers['x-admin-pin'];
  return String(provided ?? '').trim() === expected;
}

const brandingSchema = z.object({
  appName: z.string().min(1).max(60).optional(),
  tagline: z.string().max(80).optional(),
  logoUrl: z
    .string()
    .max(400)
    .refine(
      (v) => v === '' || v.startsWith('https://') || v.startsWith('http://') || v.startsWith('/'),
      'Logo URL must start with https://, http://, or /'
    )
    .optional(),
  accent: z
    .enum(['indigo', 'emerald', 'rose', 'amber', 'sky', 'violet', 'monochrome', 'custom'])
    .optional(),
  customHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Custom color must be a valid hex color like #111827')
    .optional(),
  contactNote: z.string().max(160).optional(),
});

// Public endpoint so the Access Gate screen also displays white-label branding
brandingRouter.get('/', (_req, res) => {
  res.json({ branding: getBranding() });
});

brandingRouter.put('/', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  const parsed = brandingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid branding settings.', details: parsed.error.flatten() });
    return;
  }
  res.json({ branding: updateBranding(parsed.data) });
});

brandingRouter.delete('/', (req, res) => {
  if (!checkAdminPin(req)) {
    res.status(401).json({ error: 'Invalid or missing Admin PIN.' });
    return;
  }
  res.json({ branding: resetBranding() });
});
