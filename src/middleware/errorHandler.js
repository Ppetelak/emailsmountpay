import { logger } from '../utils/logger.js';
import { sendErrorAlert } from '../services/discord.js';

/**
 * Handler de erro central do Express. Loga, notifica o Discord em caso de erro
 * inesperado (5xx) e responde JSON. Erros esperados (com `status` 4xx) nao
 * disparam alerta no Discord para nao gerar ruido.
 */
// eslint-disable-next-line no-unused-vars -- a assinatura de 4 args e o que marca isto como error handler no Express
export function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  const message = err.message || 'Erro interno';

  logger.error('Erro na requisicao', {
    method: req.method,
    path: req.originalUrl,
    status,
    message,
    stack: err.stack,
  });

  if (status >= 500) {
    // fire-and-forget: nao bloqueia a resposta
    sendErrorAlert({
      detalhe: `${req.method} ${req.originalUrl} -> ${message}`,
      contexto: 'Erro interno da aplicacao',
    });
  }

  res.status(status).json({ ok: false, error: message });
}

/** 404 para rotas desconhecidas. */
export function notFound(req, res) {
  res.status(404).json({ ok: false, error: `Rota nao encontrada: ${req.method} ${req.originalUrl}` });
}
