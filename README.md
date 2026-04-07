# Microserviço de Notificação via WhatsApp (GHL)

Microserviço Node.js para receber webhook de lead, resolver o vendedor responsável no GoHighLevel (GHL) e enviar uma notificação interna via canal SMS (gateway WhatsApp).

## Objetivo

Garantir envio padronizado pelo número central da operação, evitando variações de dispositivo/owner na automação nativa.

## Glossário (IDs e termos)

- `contact_id` / `contactId`: ID do contato do lead que chegou no workflow.
- `user_id` / `owner_id` / `assignedTo`: ID do usuário (vendedor) responsável pelo lead.
- `USER_ID_CENTRAL` (env): ID do usuário central que deve ser o owner temporário para envio.
- `sellerContactId`: ID do contato do vendedor encontrado no GHL via telefone.
- `location_id` / `locationId` / `GHL_LOCATION_ID`: ID da subconta (Location) no GHL.
- `WEBHOOK_SECRET`: segredo para autenticar chamadas no endpoint do webhook.
- `PIT Token` (`GHL_PIT_TOKEN`): token da API do GHL para a subconta.

## Endpoints do microserviço

- `GET /health`
- `POST /webhook/notify-lead`

Autenticação do webhook (uma das opções):

- Header `x-webhook-secret: <WEBHOOK_SECRET>`
- Header `Authorization: Bearer <WEBHOOK_SECRET>`
- Query param `?token=<WEBHOOK_SECRET>` (útil quando o CRM não permite headers customizados)

## Endpoints GHL usados

Base URL: `https://services.leadconnectorhq.com`

- `GET /contacts/{contactId}`
  - https://marketplace.gohighlevel.com/docs/ghl/contacts/get-contact
- `GET /users/{userId}`
  - https://marketplace.gohighlevel.com/docs/ghl/users/get-user
- `POST /contacts/search`
  - https://marketplace.gohighlevel.com/docs/ghl/contacts/search-contacts-advanced
- `PUT /contacts/{contactId}`
  - https://marketplace.gohighlevel.com/docs/ghl/contacts/update-contact
- `GET /conversations/search?contactId={contactId}`
  - https://marketplace.gohighlevel.com/docs/ghl/conversations/search-conversation
- `POST /conversations/`
  - https://marketplace.gohighlevel.com/docs/ghl/conversations/create-conversation
- `POST /conversations/messages`
  - https://marketplace.gohighlevel.com/docs/ghl/conversations/send-a-new-message
- `GET /custom-fields` (referência para mapear campo de interesse)
  - https://marketplace.gohighlevel.com/docs/ghl/locations/get-custom-fields

## Fluxo de negócio implementado

1. Recebe webhook em `POST /webhook/notify-lead`.
2. Extrai `contact_id/contactId`.
3. Busca contato do lead (`GET /contacts/{contactId}`).
4. Resolve vendedor por `assignedTo` ou fallback de payload (`owner_id`, `user_id`, etc).
5. Busca usuário do vendedor (`GET /users/{userId}`).
6. Normaliza telefone e busca contato do vendedor (`POST /contacts/search`).
7. Atualiza owner do contato do vendedor para `USER_ID_CENTRAL` (`PUT /contacts/{contactId}`).
8. Busca/cria conversa (`GET /conversations/search` / `POST /conversations/`).
9. Envia mensagem (`POST /conversations/messages`).

## Template da mensagem

```text
🚨 NOVO LEAD - NOXCAR 🚨

📌 Cliente: {nome}
🚗 Interesse: {veiculo}
📞 Telefone: {telefone}
👤 Responsável: {responsavel}

⚡ Favor realizar o contato o quanto antes!
```

## Variáveis de ambiente (subconta)

Copie:

```bash
cp .env.example .env
```

Tabela de configuração por subconta:

- `PORT`: porta interna do serviço (padrão atual: `1239`).
- `HOST`: host de bind (`0.0.0.0` para PM2/Nginx no mesmo host).
- `GHL_BASE_URL`: manter `https://services.leadconnectorhq.com`.
- `GHL_API_VERSION`: manter `2021-07-28` (ou versão compatível adotada no ambiente).
- `GHL_LOCATION_ID`: ID da subconta/location.
- `GHL_PIT_TOKEN`: token API da subconta.
- `USER_ID_CENTRAL`: userId central de envio.
- `WEBHOOK_SECRET`: segredo do webhook (obrigatório em produção).
- `VEHICLE_CUSTOM_FIELD_KEY`: chave do custom field de veículo (ex.: `veiculo_de_interesse`).
- `CREATE_CONVERSATION_IF_MISSING`: `true|false`.
- `IDEMPOTENCY_ENABLED`: `true|false`.
- `IDEMPOTENCY_WINDOW_MINUTES`: janela para ignorar duplicados já processados.
- `IDEMPOTENCY_PENDING_TIMEOUT_MINUTES`: timeout de evento pendente.
- `SEND_MESSAGE_RETRY_COUNT`: retries adicionais de envio.
- `SEND_MESSAGE_RETRY_BASE_DELAY_MS`: delay base do backoff exponencial.

## O que trocar para usar em outra subconta

Substituir obrigatoriamente:

1. `GHL_PIT_TOKEN`
2. `GHL_LOCATION_ID`
3. `USER_ID_CENTRAL`
4. `WEBHOOK_SECRET`
5. (se necessário) `VEHICLE_CUSTOM_FIELD_KEY`
6. Domínio/subdomínio no Nginx (se não usar o mesmo)

Recomendação operacional:

- Rotacionar `WEBHOOK_SECRET` e `GHL_PIT_TOKEN` ao migrar subconta.
- Validar se o workflow envia `contact_id` e preferencialmente `owner_id` + `location_id`.

## Exemplo de payload (workflow)

Mínimo:

```json
{
  "contact_id": "xLTLKo6P7kVJ8op3czEG"
}
```

Recomendado:

```json
{
  "contact_id": "xLTLKo6P7kVJ8op3czEG",
  "owner_id": "hKQQO9imgrn9DlZXREQ9",
  "location_id": "wbSVxrr4mvYNRaIw1eJ7",
  "workflow": {
    "id": "wf-001",
    "name": "Notificar vendedor"
  }
}
```

## Logs gerados

- `logs/webhook-events.json`: auditoria de eventos recebidos/processados.
- `logs/errors.json`: falhas de integração/regra.
- `logs/idempotency-state.json`: estado de idempotência.

## Deploy seguro (subdomínio atual: webhooks.zoitech.com.br)

Este projeto está configurado para publicar no caminho:

- `https://webhooks.zoitech.com.br/noxcar/webhook/notify-lead`

### 1) Instalação e PM2

```bash
cd /opt/noxcar-webhook
npm ci --omit=dev
pm2 start app.js --name noxcar-webhook --cwd /opt/noxcar-webhook --update-env
pm2 save
pm2 startup
```

Validação interna:

```bash
curl -i http://127.0.0.1:1239/health
```

### 2) Nginx (reverse proxy)

No `server` de `webhooks.zoitech.com.br`, manter:

```nginx
location /noxcar/ {
    proxy_pass http://127.0.0.1:1239/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Aplicar:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Validação pública:

```bash
curl -i https://webhooks.zoitech.com.br/noxcar/health
```

### 3) Configuração do Workflow (CRM)

Se o CRM aceita header custom:

- URL: `https://webhooks.zoitech.com.br/noxcar/webhook/notify-lead`
- Header: `x-webhook-secret: <WEBHOOK_SECRET>`

Se o CRM não aceita header custom:

- URL: `https://webhooks.zoitech.com.br/noxcar/webhook/notify-lead?token=<WEBHOOK_SECRET>`

### 4) Teste de produção

```bash
curl -i -X POST "https://webhooks.zoitech.com.br/noxcar/webhook/notify-lead?token=<WEBHOOK_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{"contact_id":"SEU_CONTACT_ID","owner_id":"SEU_USER_ID","location_id":"SEU_LOCATION_ID"}'
```

## Troubleshooting rápido

- `401 Não autorizado`: token/header inválido em relação ao `WEBHOOK_SECRET`.
- `400 Lead sem usuário responsável`: lead sem `assignedTo` e payload sem `owner_id/user_id`.
- `422` da API GHL: payload incompatível com endpoint (checar `locationId`, paginação e campos).
- `502` no domínio: Nginx sem conexão no Node (`pm2 status`, `curl 127.0.0.1:1239/health`, `nginx -t`).

## Commit para o repositório

Repositório alvo: `https://github.com/raul-benk/notifications-whatsapp.git`

Se este diretório local não está git (caso atual), faça:

```bash
cd "/Users/raulbehnke"
rm -rf notifications-whatsapp

# clone do repo oficial
git clone https://github.com/raul-benk/notifications-whatsapp.git

# copie o projeto ajustado para dentro do repo (incluindo .env se essa for sua decisão)
rsync -av --delete "/Users/raulbehnke/microservice - noxcar/" "/Users/raulbehnke/notifications-whatsapp/"

cd "/Users/raulbehnke/notifications-whatsapp"
git add README.md .env.example src app.js webhook-capture.js package.json package-lock.json

git commit -m "docs: README operacional para subcontas, deploy e integração GHL"
git push origin main
```

Se for versionar `.env`, faça conscientemente (contém segredos).
