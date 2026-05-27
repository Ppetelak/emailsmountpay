import { Router } from 'express';
import { config } from '../config.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireItemsArray, isValidEmail, isNonEmptyString } from '../utils/validate.js';
import { resolveTemplate, TEMPLATE_TYPES } from '../services/templates.js';
import { sendTemplateEmail } from '../services/mailgun.js';
import { sendErrorAlert } from '../services/discord.js';
import { logger } from '../utils/logger.js';

const router = Router();

/**
 * Processa uma lista de itens com um resolvedor que decide template/assunto/erro
 * por item. Envia em blocos sequenciais respeitando SEND_CONCURRENCY.
 *
 * @param {object[]} items
 * @param {(item)=>({to,name,subject,template,tipo})|{error:string}} prepare
 * @param {string} contexto  para os alertas do Discord
 */
async function processItems(items, prepare, contexto) {
  const errors = [];
  const counters = Object.fromEntries(TEMPLATE_TYPES.map((t) => [t, 0]));
  let total = 0;

  // divide em blocos do tamanho da concorrencia e processa cada bloco em paralelo
  for (let i = 0; i < items.length; i += config.sendConcurrency) {
    const slice = items.slice(i, i + config.sendConcurrency);
    const results = await Promise.all(
      slice.map(async (item) => {
        const prepared = prepare(item);

        if (prepared.error) {
          await sendErrorAlert({
            nome: item.name,
            email: item.email,
            tipo: item.type || item.template,
            detalhe: prepared.error,
            contexto,
          });
          return { ok: false, email: item.email, reason: prepared.error };
        }

        try {
          const r = await sendTemplateEmail(prepared);
          if (r.ok) {
            return { ok: true, counterKey: prepared.counterKey };
          }
          const reason = `Status ${r.status} - ${r.body}`;
          logger.warn('Mailgun rejeitou envio', { email: prepared.to, status: r.status });
          await sendErrorAlert({ nome: prepared.name, email: prepared.to, tipo: prepared.template, detalhe: reason, contexto });
          return { ok: false, email: prepared.to, reason };
        } catch (e) {
          const reason = String(e?.message || e);
          logger.error('Falha critica de rede no envio', { email: prepared.to, reason });
          await sendErrorAlert({ nome: prepared.name, email: prepared.to, tipo: prepared.template, detalhe: reason, contexto });
          return { ok: false, email: prepared.to, reason };
        }
      })
    );

    for (const r of results) {
      if (r.ok) {
        total += 1;
        if (r.counterKey && counters[r.counterKey] !== undefined) counters[r.counterKey] += 1;
      } else {
        errors.push({ email: r.email, reason: r.reason });
      }
    }
  }

  return { total, counters, errors };
}

/**
 * POST /api/send
 * Body: { items: [{ name, email, type }] }  (type = PJ | PF | FUNC)
 */
router.post(
  '/send',
  asyncHandler(async (req, res) => {
    const items = requireItemsArray(req.body);

    const result = await processItems(
      items,
      (item) => {
        if (!isNonEmptyString(item.name) || !isValidEmail(item.email) || !isNonEmptyString(item.type)) {
          return { error: 'Campos obrigatorios ausentes ou e-mail invalido (name, email, type).' };
        }
        const template = resolveTemplate(item.type);
        if (!template) {
          return { error: `Tipo de cliente invalido: ${item.type}` };
        }
        return {
          to: item.email.trim(),
          name: item.name,
          subject: config.mailgun.defaultSubject,
          template,
          counterKey: String(item.type).trim().toUpperCase(),
        };
      },
      'Envio padrao'
    );

    res.json({ ok: true, ...result });
  })
);

/**
 * POST /api/send-demand
 * Body: { items: [{ name, email, template }] }  (template explicito, sem subject)
 */
router.post(
  '/send-demand',
  asyncHandler(async (req, res) => {
    const items = requireItemsArray(req.body);

    const result = await processItems(
      items,
      (item) => {
        if (!isNonEmptyString(item.name) || !isValidEmail(item.email) || !isNonEmptyString(item.template)) {
          return { error: 'Campos obrigatorios ausentes ou e-mail invalido (name, email, template).' };
        }
        return {
          to: item.email.trim(),
          name: item.name,
          subject: '', // envio por demanda nao define assunto (igual ao comportamento atual)
          template: item.template.trim(),
        };
      },
      'Envio por demanda'
    );

    // este fluxo nao usa contadores por tipo
    res.json({ ok: true, total: result.total, errors: result.errors });
  })
);

export default router;
