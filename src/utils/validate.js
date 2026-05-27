/**
 * Validacoes simples de entrada usadas pelas rotas de envio.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_RE.test(email.trim());
}

export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(value) {
  return typeof value === 'string' && DATE_RE.test(value.trim());
}

/**
 * Garante que o corpo tem `items` como array nao-vazio.
 * Lanca um erro com `status` 400 quando invalido (capturado pelo errorHandler).
 */
export function requireItemsArray(body) {
  if (!body || !Array.isArray(body.items)) {
    const err = new Error('Corpo invalido: esperado um campo "items" do tipo array.');
    err.status = 400;
    throw err;
  }
  if (body.items.length === 0) {
    const err = new Error('Nenhum item recebido para envio.');
    err.status = 400;
    throw err;
  }
  return body.items;
}
