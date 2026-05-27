/**
 * Mapeamento centralizado de tipo de cliente -> nome do template no Mailgun.
 * Antes essa regra vivia no Apps Script; agora fica aqui para que trocar um
 * template nao exija mexer na planilha.
 */

const TEMPLATE_MAP = {
  PJ: 'boasvindaspj',
  PF: 'boasvindaspf',
  FUNC: 'boasvindasfunc',
};

/**
 * @param {string} tipo - "PJ" | "PF" | "FUNC" (case-insensitive)
 * @returns {string|null} nome do template ou null se o tipo for invalido
 */
export function resolveTemplate(tipo) {
  const key = String(tipo || '').trim().toUpperCase();
  return TEMPLATE_MAP[key] || null;
}

/** Chaves validas (PJ/PF/FUNC) usadas para inicializar contadores. */
export const TEMPLATE_TYPES = Object.keys(TEMPLATE_MAP);
