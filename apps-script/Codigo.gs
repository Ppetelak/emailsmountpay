/*** ============================================================
 *  Disparador MountPay — versao que fala com a aplicacao Node.js
 *  Cole este arquivo no Apps Script da planilha (substitui o antigo).
 *  Nao ha mais segredos do Mailgun/Discord aqui: eles ficam na app.
 *  ============================================================ ***/

/*** CONFIGURACAO — preencher apos o deploy da aplicacao ***/
const APP_BASE_URL = "https://SEU-DOMINIO-DA-APP";   // ex: https://envio.mountpay.com.br
const APP_API_KEY  = "COLE_AQUI_O_APP_API_KEY";      // mesmo valor do .env da aplicacao (APP_API_KEY)
const CHUNK_SIZE   = 50;                              // linhas por requisicao (evita timeout do UrlFetchApp)

/*** Helper: chama a aplicacao e devolve o JSON (lanca erro em status != 2xx) ***/
function _chamarApp(path, method, bodyObj) {
  const options = {
    "method": method,
    "contentType": "application/json",
    "headers": { "X-API-Key": APP_API_KEY },
    "muteHttpExceptions": true
  };
  if (bodyObj) options.payload = JSON.stringify(bodyObj);

  const resp = UrlFetchApp.fetch(APP_BASE_URL + path, options);
  const code = resp.getResponseCode();
  const text = resp.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error("App retornou " + code + ": " + text);
  }
  return JSON.parse(text);
}

/*** Helper: divide um array em blocos de tamanho fixo ***/
function _chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/*** ENVIO PADRAO — aba "Envio" (Nome | Email | Tipo) ***/
function enviarLeadsMailgun() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("Envio");
  if (!sheet) { ui.alert("Erro: a aba 'Envio' nao foi encontrada!"); return; }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) { ui.alert("Nao ha leads para enviar na aba 'Envio'."); return; }

  const data = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
  const items = [];
  data.forEach(function (r) {
    const name = r[0], email = r[1], type = r[2];
    if (name && email && type) items.push({ name: name, email: email, type: String(type).trim() });
  });
  if (items.length === 0) { ui.alert("Nenhuma linha valida na aba 'Envio'."); return; }

  const totais = { PJ: 0, PF: 0, FUNC: 0 };
  const erros = [];
  try {
    _chunk(items, CHUNK_SIZE).forEach(function (bloco) {
      const res = _chamarApp("/api/send", "post", { items: bloco });
      if (res.counters) {
        totais.PJ   += res.counters.PJ   || 0;
        totais.PF   += res.counters.PF   || 0;
        totais.FUNC += res.counters.FUNC || 0;
      }
      if (res.errors) res.errors.forEach(function (e) { erros.push(e); });
    });
  } catch (e) {
    ui.alert("Falha ao contatar a aplicacao de envio:\n\n" + e.message);
    return;
  }

  const enviados = totais.PJ + totais.PF + totais.FUNC;
  if (enviados > 0) gravarHistorico(totais.PJ, totais.PF, totais.FUNC);

  let msg = "Envios processados!\n\n" +
            "• PJ: " + totais.PJ + "\n• PF: " + totais.PF + "\n• FUNC: " + totais.FUNC +
            "\n\nTotal enviado: " + enviados;
  if (erros.length) msg += "\n\n⚠️ " + erros.length + " erro(s) - detalhes enviados ao Discord.";
  ui.alert(msg);
}

/*** ENVIO POR DEMANDA — aba "EnvioDemanda" (Nome | Email | Template) ***/
function enviarLeadsDemandaMailgun() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("EnvioDemanda");
  if (!sheet) { ui.alert("Erro: a aba 'EnvioDemanda' nao foi encontrada!"); return; }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) { ui.alert("Nao ha leads na aba 'EnvioDemanda'."); return; }

  const data = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
  const items = [];
  data.forEach(function (r) {
    const name = r[0], email = r[1], template = r[2];
    if (name && email && template) items.push({ name: name, email: email, template: String(template).trim() });
  });
  if (items.length === 0) { ui.alert("Nenhuma linha valida na aba 'EnvioDemanda'."); return; }

  let total = 0;
  const erros = [];
  try {
    _chunk(items, CHUNK_SIZE).forEach(function (bloco) {
      const res = _chamarApp("/api/send-demand", "post", { items: bloco });
      total += res.total || 0;
      if (res.errors) res.errors.forEach(function (e) { erros.push(e); });
    });
  } catch (e) {
    ui.alert("Falha ao contatar a aplicacao de envio:\n\n" + e.message);
    return;
  }

  let msg = "Envios por demanda concluidos!\n\nTotal enviado: " + total;
  if (erros.length) msg += "\n\n⚠️ " + erros.length + " erro(s) - detalhes no Discord.";
  ui.alert(msg);
}

/*** RELATORIO — busca via aplicacao e escreve em "Metricas Mailgun" ***/
function consultarEstatisticasMailgun() {
  const ui = SpreadsheetApp.getUi();

  const r1 = ui.prompt("Relatorio Mailgun", "DATA DE INICIO (AAAA-MM-DD):", ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const inicio = r1.getResponseText().trim();

  const r2 = ui.prompt("Relatorio Mailgun", "DATA DE FIM (AAAA-MM-DD):", ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const fim = r2.getResponseText().trim();

  const rx = /^\d{4}-\d{2}-\d{2}$/;
  if (!rx.test(inicio) || !rx.test(fim)) { ui.alert("Use o formato AAAA-MM-DD."); return; }

  let res;
  try {
    res = _chamarApp("/api/reports?begin=" + inicio + "&end=" + fim, "get", null);
  } catch (e) {
    ui.alert("Erro ao gerar relatorio:\n\n" + e.message);
    return;
  }
  if (!res.rows || res.rows.length === 0) { ui.alert("Nenhum evento encontrado no periodo."); return; }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Metricas Mailgun");
  if (!sheet) sheet = ss.insertSheet("Metricas Mailgun");
  sheet.clear();
  sheet.appendRow(res.headers);
  sheet.getRange(1, 1, 1, res.headers.length).setFontWeight("bold").setBackground("#d9ead3");
  sheet.getRange(2, 1, res.rows.length, res.headers.length).setValues(res.rows);
  sheet.autoResizeColumns(1, res.headers.length);
  ui.alert("Relatorio gerado! " + res.rows.length + " eventos.");
}

/*** HISTORICO ***/
function gravarHistorico(qtdPj, qtdPf, qtdFunc) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Historico");
  if (!sheet) {
    sheet = ss.insertSheet("Historico");
    sheet.appendRow(["Data", "Horario", "Qtd PJ", "Qtd PF", "Qtd FUNC"]);
    sheet.getRange("A1:E1").setFontWeight("bold").setBackground("#f3f3f3");
  }
  const agora = new Date();
  const tz = ss.getSpreadsheetTimeZone();
  sheet.appendRow([
    Utilities.formatDate(agora, tz, "dd/MM/yyyy"),
    Utilities.formatDate(agora, tz, "HH:mm:ss"),
    qtdPj, qtdPf, qtdFunc
  ]);
}

/*** LIMPAR ***/
function limparPlanilhaEnvio() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert("Limpar Dados", "Apagar todos os registros da aba 'Envio'?", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Envio");
  if (!sheet) return;
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).clearContent();
    ui.alert("Lista de envio limpa.");
  } else {
    ui.alert("A lista ja esta vazia.");
  }
}

/*** MENU ***/
function onOpen() {
  SpreadsheetApp.getUi().createMenu("📬 Disparador MountPay")
    .addItem("Enviar Leads padrao (Aba Envio)", "enviarLeadsMailgun")
    .addItem("Enviar Leads por Demanda (Aba EnvioDemanda)", "enviarLeadsDemandaMailgun")
    .addSeparator()
    .addItem("Consultar Estatisticas de Entrega", "consultarEstatisticasMailgun")
    .addSeparator()
    .addItem("Limpar Lista de Envio", "limparPlanilhaEnvio")
    .addToUi();
}
