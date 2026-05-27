import 'dotenv/config';

/**
 * Carrega e valida as variaveis de ambiente na inicializacao.
 * Falha cedo (lanca erro) se algum segredo obrigatorio estiver faltando,
 * para nao subir um servidor que vai quebrar na primeira requisicao.
 */

function required(name) {
  const value = process.env[name];
  if (!value || String(value).trim() === '') {
    throw new Error(`Variavel de ambiente obrigatoria ausente: ${name}. Confira o seu arquivo .env (use .env.example como base).`);
  }
  return value.trim();
}

function optional(name, fallback) {
  const value = process.env[name];
  return value && String(value).trim() !== '' ? value.trim() : fallback;
}

export const config = {
  port: Number(optional('PORT', '3000')),

  appApiKey: required('APP_API_KEY'),

  mailgun: {
    apiKey: required('MAILGUN_API_KEY'),
    domain: required('MAILGUN_DOMAIN'),
    baseUrl: optional('MAILGUN_BASE_URL', 'https://api.mailgun.net'),
    from: optional('MAIL_FROM', 'MountPay <noreply@email.mountpay.com.br>'),
    defaultSubject: optional('DEFAULT_SUBJECT', 'Bem Vindo ao MountPay'),
  },

  discordWebhookUrl: required('DISCORD_WEBHOOK_URL'),

  sendConcurrency: Math.max(1, Number(optional('SEND_CONCURRENCY', '1'))),
  reportTimezone: optional('REPORT_TIMEZONE', 'America/Sao_Paulo'),
};
