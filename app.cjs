/**
 * Ponto de entrada para o Phusion Passenger (Plesk).
 *
 * Por que .cjs: o package.json usa "type": "module", entao um arquivo .js
 * seria tratado como ESM. O Passenger carrega o startup file via require(),
 * o que pode falhar com ESM. Este arquivo eh CommonJS de proposito e usa
 * import() dinamico para carregar o app ESM (src/server.js).
 *
 * Tambem grava QUALQUER erro de inicializacao em passenger-error.log,
 * para diagnostico quando o log do Plesk nao estiver acessivel.
 */
const fs = require('fs');
const path = require('path');

const logFile = path.join(__dirname, 'passenger-error.log');

function logErr(prefix, err) {
  const detail = err && err.stack ? err.stack : String(err);
  const line = `[${new Date().toISOString()}] ${prefix}: ${detail}\n`;
  try {
    fs.appendFileSync(logFile, line);
  } catch (_) {
    // se nem conseguir escrever o log, nao ha o que fazer
  }
}

process.on('uncaughtException', (err) => logErr('uncaughtException', err));
process.on('unhandledRejection', (err) => logErr('unhandledRejection', err));

import('./src/server.js').catch((err) => {
  logErr('Falha ao iniciar src/server.js', err);
  process.exit(1);
});
