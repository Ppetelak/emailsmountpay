import crypto from 'node:crypto';
import { config } from '../config.js';

/**
 * Confere o header X-API-Key contra APP_API_KEY usando comparacao de tempo
 * constante (evita timing attacks). Aplicado nas rotas /api/*.
 */
export function requireApiKey(req, res, next) {
  const provided = req.get('X-API-Key') || '';
  const expected = config.appApiKey;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);

  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok) {
    return res.status(401).json({ ok: false, error: 'Nao autorizado: X-API-Key invalido ou ausente.' });
  }
  next();
}
