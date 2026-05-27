import { config } from '../config.js';

/**
 * Integracao com a API do Mailgun: envio de mensagens com template e
 * consulta de eventos (para o relatorio).
 */

function authHeader() {
  const token = Buffer.from(`api:${config.mailgun.apiKey}`).toString('base64');
  return `Basic ${token}`;
}

function messagesUrl() {
  return `${config.mailgun.baseUrl}/v3/${config.mailgun.domain}/messages`;
}

function eventsUrl(query) {
  const qs = new URLSearchParams(query).toString();
  return `${config.mailgun.baseUrl}/v3/${config.mailgun.domain}/events?${qs}`;
}

/**
 * Envia um e-mail baseado em template do Mailgun.
 * @returns {Promise<{ok:boolean,status:number,body:string}>}
 */
export async function sendTemplateEmail({ to, name, subject, template }) {
  const form = new URLSearchParams();
  form.set('from', config.mailgun.from);
  form.set('to', to);
  if (subject) form.set('subject', subject);
  form.set('template', template);
  form.set('h:X-Mailgun-Variables', JSON.stringify({ name: name || '' }));

  const resp = await fetch(messagesUrl(), {
    method: 'POST',
    headers: {
      Authorization: authHeader(),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });

  const body = await resp.text().catch(() => '');
  return { ok: resp.ok, status: resp.status, body };
}

/**
 * Busca eventos no periodo informado, seguindo a paginacao do Mailgun
 * (`paging.next`) para nao truncar em 300 itens como a versao antiga.
 *
 * @param {object} p
 * @param {number} p.begin  timestamp UNIX (segundos)
 * @param {number} p.end    timestamp UNIX (segundos)
 * @param {number} [p.maxEvents] teto de seguranca para nao varrer infinito
 * @returns {Promise<object[]>}
 */
export async function getEvents({ begin, end, maxEvents = 5000 }) {
  const first = eventsUrl({
    begin,
    end,
    ascending: 'yes',
    limit: '300',
  });

  const all = [];
  let nextUrl = first;

  while (nextUrl && all.length < maxEvents) {
    const resp = await fetch(nextUrl, {
      method: 'GET',
      headers: { Authorization: authHeader() },
    });

    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      const err = new Error(`Mailgun retornou ${resp.status} ao buscar eventos: ${body}`);
      err.status = 502;
      throw err;
    }

    const data = await resp.json();
    const items = Array.isArray(data.items) ? data.items : [];
    all.push(...items);

    // Mailgun sinaliza fim quando a pagina volta vazia, mesmo havendo paging.next
    const next = data.paging && data.paging.next;
    nextUrl = items.length > 0 && next ? next : null;
  }

  return all;
}

/**
 * Extrai o nome do template de um evento, com os mesmos fallbacks da versao
 * original do Apps Script.
 */
export function extractTemplate(ev) {
  if (ev.message && ev.message.template && ev.message.template.name) {
    return ev.message.template.name;
  }
  if (ev['user-variables'] && ev['user-variables'].template) {
    return ev['user-variables'].template;
  }
  if (ev.user_variables && ev.user_variables.template) {
    return ev.user_variables.template;
  }
  if (Array.isArray(ev.campaigns) && ev.campaigns.length > 0) {
    return typeof ev.campaigns[0] === 'string' ? ev.campaigns[0] : ev.campaigns[0].name || 'N/A';
  }
  return 'N/A';
}
