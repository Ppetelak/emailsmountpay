import { Router } from 'express';

const router = Router();

/** Health check publico (sem auth) para uptime/monitor de deploy. */
router.get('/health', (req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString() });
});

export default router;
