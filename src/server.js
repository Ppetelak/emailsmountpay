import express from 'express';
import { config } from './config.js';
import { logger } from './utils/logger.js';
import { requireApiKey } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import healthRoutes from './routes/health.js';
import sendRoutes from './routes/send.js';
import reportRoutes from './routes/reports.js';

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Health check publico (sem auth)
app.use(healthRoutes);

// Rotas protegidas por X-API-Key
app.use('/api', requireApiKey, sendRoutes);
app.use('/api', requireApiKey, reportRoutes);

// 404 + handler de erro central (precisa vir por ultimo)
app.use(notFound);
app.use(errorHandler);

app.listen(config.port, () => {
  logger.info('Aplicacao de envio iniciada', {
    port: config.port,
    mailgunDomain: config.mailgun.domain,
    mailgunBaseUrl: config.mailgun.baseUrl,
  });
});
