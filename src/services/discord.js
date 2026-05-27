import { config } from '../config.js';
import { logger } from '../utils/logger.js';

/**
 * Envia um alerta de erro estruturado para o Discord (mesmo formato de embed
 * usado antes no Apps Script). Uma falha ao notificar o Discord nunca derruba
 * a requisicao: o erro e apenas logado.
 *
 * @param {object} p
 * @param {string} [p.nome]      Nome do cliente/lead
 * @param {string} [p.email]     E-mail do destinatario
 * @param {string} [p.tipo]      Tipo de cliente ou nome do template
 * @param {string}  p.detalhe    Mensagem de erro
 * @param {string} [p.contexto]  Origem do erro (ex: "Envio padrao", "Relatorio")
 */
export async function sendErrorAlert({ nome, email, tipo, detalhe, contexto }) {
  const payload = {
    embeds: [
      {
        title: '⚠️ Erro no disparo de e-mails da MountPay',
        color: 15158332,
        fields: [
          { name: 'Cliente / Lead', value: trunc(nome) || 'Nao informado', inline: true },
          { name: 'E-mail', value: trunc(email) || 'Nao informado', inline: true },
          { name: 'Tipo / Template', value: trunc(tipo) || 'Vazio', inline: true },
          { name: 'Contexto', value: trunc(contexto) || 'Geral', inline: false },
          { name: 'Detalhes do Erro', value: '```text\n' + trunc(detalhe, 1000) + '\n```' },
        ],
        footer: { text: 'Aplicacao de Envio — MountPay' },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  try {
    const resp = await fetch(config.discordWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      logger.warn('Discord retornou status nao-OK', { status: resp.status, body });
    }
  } catch (e) {
    logger.warn('Falha ao enviar alerta para o Discord', { error: String(e?.message || e) });
  }
}

/** Discord limita o tamanho dos campos do embed; corta com seguranca. */
function trunc(value, max = 256) {
  if (value === undefined || value === null) return '';
  const s = String(value);
  return s.length > max ? s.slice(0, max - 3) + '...' : s;
}
