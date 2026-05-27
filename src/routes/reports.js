import { Router } from 'express';
import { config } from '../config.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { isValidDate } from '../utils/validate.js';
import { getEvents, extractTemplate } from '../services/mailgun.js';

const router = Router();

const HEADERS = [
  'Data/Hora',
  'Destinatario',
  'Evento/Status',
  'Assunto',
  'Template Utilizado',
  'Mensagem de Retorno',
];

/** Formata um Date no fuso configurado como "dd/MM/yyyy HH:mm:ss". */
function formatDate(date) {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: config.reportTimezone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

function recipientOf(ev) {
  if (ev.recipient) return ev.recipient;
  if (ev.message && ev.message.headers && ev.message.headers.to) return ev.message.headers.to;
  return 'N/A';
}

function subjectOf(ev) {
  if (ev.message && ev.message.headers && ev.message.headers.subject) return ev.message.headers.subject;
  return 'N/A';
}

function reasonOf(ev) {
  const status = ev.event;
  if (status === 'failed' && ev['delivery-status']) {
    return (
      ev['delivery-status'].description ||
      ev['delivery-status'].message ||
      'Falha permanente/temporaria'
    );
  }
  if (status === 'delivered') return 'Entregue com sucesso pelos servidores';
  return 'N/A';
}

/**
 * GET /api/reports?begin=YYYY-MM-DD&end=YYYY-MM-DD
 * Busca eventos no Mailgun, formata e devolve linhas prontas para a planilha.
 */
router.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const begin = String(req.query.begin || '').trim();
    const end = String(req.query.end || '').trim();

    if (!isValidDate(begin) || !isValidDate(end)) {
      const err = new Error('Parametros begin/end invalidos. Use o formato AAAA-MM-DD.');
      err.status = 400;
      throw err;
    }

    const beginTs = Math.floor(new Date(`${begin}T00:00:00Z`).getTime() / 1000);
    const endTs = Math.floor(new Date(`${end}T23:59:59Z`).getTime() / 1000);

    const eventos = await getEvents({ begin: beginTs, end: endTs });

    const rows = eventos.map((ev) => [
      formatDate(new Date(ev.timestamp * 1000)),
      recipientOf(ev),
      ev.event || 'N/A',
      subjectOf(ev),
      extractTemplate(ev),
      reasonOf(ev),
    ]);

    res.json({ ok: true, count: rows.length, headers: HEADERS, rows });
  })
);

export default router;
