# envioEmails-dashboard

Aplicação Node.js (Express) que fica **entre o Google Sheets e o Mailgun**. A planilha
faz chamadas HTTP autenticadas para esta aplicação; ela resolve o template, dispara os
e-mails no Mailgun, envia alertas de erro para o Discord e gera os relatórios já
formatados para a planilha apenas exibir.

```
Google Sheets (Apps Script) ──HTTPS + X-API-Key──► esta app ──► Mailgun
        ▲                                              │
        └──────── JSON (resumo / relatório) ◄──────────┤
                                                       └──► Discord (alertas de erro)
```

## Pré-requisitos

- Node.js 20+
- Conta no Mailgun com domínio verificado e os templates `boasvindaspj`, `boasvindaspf`,
  `boasvindasfunc` criados
- Um webhook de Discord para receber os alertas de erro

## Endpoints

| Método | Rota | Auth | Descrição |
|---|---|---|---|
| `GET`  | `/health` | — | Health check (`{ status: "ok" }`) |
| `POST` | `/api/send` | `X-API-Key` | Envio padrão. Body: `{ items: [{ name, email, type }] }` (type = PJ\|PF\|FUNC) |
| `POST` | `/api/send-demand` | `X-API-Key` | Envio por demanda. Body: `{ items: [{ name, email, template }] }` |
| `GET`  | `/api/reports?begin=YYYY-MM-DD&end=YYYY-MM-DD` | `X-API-Key` | Relatório de eventos formatado |

Respostas de envio incluem `total`, `counters` (no `/api/send`) e `errors` (lista de
`{ email, reason }`). Erros de item também são enviados ao Discord.

## Rodar localmente

```bash
cp .env.example .env      # no Windows PowerShell: Copy-Item .env.example .env
# edite o .env com as credenciais NOVAS (rotacionadas)
npm install
npm start                 # ou: npm run dev  (reinicia ao salvar)
```

Teste rápido:

```bash
curl http://localhost:3000/health

# sem chave -> 401
curl -X POST http://localhost:3000/api/send

# com chave -> envia
curl -X POST http://localhost:3000/api/send \
  -H "X-API-Key: SEU_APP_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"items":[{"name":"Fulano","email":"voce@exemplo.com","type":"PF"}]}'
```

## Variáveis de ambiente

Veja `.env.example`. As obrigatórias são `APP_API_KEY`, `MAILGUN_API_KEY`,
`MAILGUN_DOMAIN` e `DISCORD_WEBHOOK_URL`. A app **não sobe** se faltar alguma.

> ⚠️ **Segurança:** as credenciais que estavam no Apps Script antigo vazaram.
> Gere uma **nova Sending API key** no Mailgun e um **novo webhook** no Discord antes
> de usar em produção, e nunca mais coloque segredos no Apps Script.

## Deploy

### Render / Railway (mais simples)
1. Suba este repositório no GitHub.
2. Crie um Web Service apontando para o repo (build: `npm install`, start: `npm start`).
3. Configure as variáveis de ambiente no painel (as mesmas do `.env`).
4. A plataforma fornece uma URL HTTPS pública — é o `APP_BASE_URL` do Apps Script.

### Docker / VPS própria
```bash
docker compose up -d --build
```
Coloque um Nginx (ou Caddy/Traefik) na frente como reverse proxy com HTTPS
(Let's Encrypt) apontando para a porta `3000` do container. O domínio público com
HTTPS é o `APP_BASE_URL`.

## Integração com o Google Sheets

1. Abra a planilha → **Extensões → Apps Script**.
2. Substitua o código pelo conteúdo de [`apps-script/Codigo.gs`](apps-script/Codigo.gs).
3. No topo, preencha:
   - `APP_BASE_URL` = URL pública da app (ex.: `https://envio.mountpay.com.br`)
   - `APP_API_KEY` = o mesmo valor de `APP_API_KEY` do `.env`
4. Salve, recarregue a planilha — o menu **📬 Disparador MountPay** aparece via `onOpen`.
5. Abas esperadas: `Envio` (Nome | Email | Tipo), `EnvioDemanda` (Nome | Email | Template).
   As abas `Historico` e `Metricas Mailgun` são criadas automaticamente.

Lotes grandes são enviados em blocos de `CHUNK_SIZE` (50) linhas por requisição para
evitar o limite de 6 minutos de execução do `UrlFetchApp`.

## Estrutura

```
src/
  server.js              bootstrap Express
  config.js              carrega/valida .env
  middleware/            auth (X-API-Key) + error handler central
  routes/                health, send (/send + /send-demand), reports
  services/              mailgun, discord, templates (mapa PJ/PF/FUNC)
  utils/                 logger, validate, asyncHandler
apps-script/Codigo.gs    código novo para colar no Apps Script
```
