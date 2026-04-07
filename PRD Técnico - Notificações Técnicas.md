# 📄 PRD Técnico — Microserviço de Notificação Interna via WhatsApp (GHL)

## 🧠 1. Visão Geral

### 🎯 Objetivo

Desenvolver um microserviço responsável por enviar **notificações internas de novos leads via WhatsApp**, garantindo que:

* A mensagem seja enviada **sempre pelo número central da empresa**
* O destinatário seja o **vendedor responsável pelo lead**
* A limitação nativa do GoHighLevel seja contornada via controle de ownership

---

## 🚨 Problema Atual

* Workflows do GHL enviam mensagens a partir de dispositivos variáveis
* Envio depende do **owner do contato**
* Isso gera:

  * envio pelo número errado
  * inconsistência operacional
  * quebra de padrão de comunicação

---

## 💡 Solução Proposta

Criar um microserviço que:

1. Recebe um webhook com `contactId`
2. Resolve o **vendedor responsável (userId)**
3. Localiza o contato do vendedor
4. **Reatribui temporariamente o owner para o usuário central**
5. Dispara o SMS (que vira WhatsApp)
6. (Opcional futuro) reverte ownership

---

## 🏗️ 2. Arquitetura

### 🔧 Stack

* Node.js (ES Modules)
* Express
* Axios
* fs-extra (logs)
* PM2 (process manager)
* VPS Ubuntu + Nginx

---

### 📦 Estrutura de Pastas

```
/src
  /controllers
    webhookController.js
  /services
    ghlService.js
    notificationService.js
  /utils
    logger.js
  /config
    env.js
  /routes
    webhookRoutes.js

/logs
  webhook-events.json
  errors.json

/app.js
```

---

## 🔄 3. Fluxo Completo

```mermaid
flowchart TD

A[GHL Workflow] --> B[Webhook POST /notify-lead]

B --> C[Buscar dados do contato]
C --> D[Identificar userId responsável]

D --> E[Buscar dados do usuário]
E --> F[Extrair telefone do vendedor]

F --> G[Buscar contato do vendedor pelo telefone]

G --> H[Atualizar owner → usuário central]

H --> I[Montar mensagem]

I --> J[Enviar SMS via GHL]

J --> K[Log sucesso]
```

---

## 🌐 4. Endpoint do Microserviço

### POST `/webhook/notify-lead`

#### 📥 Payload esperado (GHL Workflow)

```json
{
  "contactId": "abc123"
}
```

---

## 🔌 5. Integração com API do GHL

Base URL:

```
https://services.leadconnectorhq.com
```

Headers:

```json
{
  "Authorization": "Bearer PIT_TOKEN",
  "Version": "2021-07-28"
}
```

---

### 🔍 5.1 Buscar contato (lead)

**GET**

```
/contacts/{contactId}
```

Retorna:

* name
* phone
* customFields
* assignedTo (userId)

---

### 👤 5.2 Buscar usuário (vendedor)

**GET**

```
/users/{userId}
```

Retorna:

* name
* phone

---

### 🔎 5.3 Buscar contato do vendedor

**POST**

```
/contacts/search
```

Body:

```json
{
  "query": "+554799999999"
}
```

---

### 🔄 5.4 Atualizar owner do contato do vendedor

**PUT**

```
/contacts/{sellerContactId}
```

```json
{
  "assignedTo": "USER_ID_CENTRAL"
}
```

---

### 📩 5.5 Enviar mensagem (SMS → WhatsApp)

**POST**

```
/conversations/messages
```

```json
{
  "type": "SMS",
  "contactId": "sellerContactId",
  "message": "conteúdo formatado"
}
```

---

## 🧠 6. Lógica de Negócio

### 🔹 Extração de dados

```js
const nome = contact.name;
const telefone = contact.phone;
const veiculo = getCustomField(contact, 'veiculo_de_interesse') || 'Não informado';
const responsavel = user.name;
```

---

### 📝 Template da Mensagem

```
🚨 NOVO LEAD - NOXCAR 🚨

📌 Cliente: {nome}
🚗 Interesse: {veiculo}
📞 Telefone: {telefone}
👤 Responsável: {responsavel}

⚡ Favor realizar o contato o quanto antes!
```

---

## ⚙️ 7. Pseudocódigo

```js
async function handleNewLead(contactId) {
  const contact = await getContact(contactId);
  const userId = contact.assignedTo;

  const user = await getUser(userId);
  const sellerPhone = user.phone;

  const sellerContact = await findContactByPhone(sellerPhone);

  await updateOwner(sellerContact.id, USER_ID_CENTRAL);

  const message = buildMessage(contact, user);

  await sendMessage(sellerContact.id, message);

  logSuccess(contactId);
}
```

---

## 🧾 8. Logs

### 📁 `/logs/webhook-events.json`

```json
{
  "timestamp": "2026-04-06T12:00:00Z",
  "contactId": "abc123",
  "status": "success",
  "seller": "João",
  "phone": "+554799999999"
}
```

---

### 📁 `/logs/errors.json`

```json
{
  "timestamp": "...",
  "error": "User not found",
  "payload": {...}
}
```

---

## ⚠️ 9. Tratamento de Erros

| Erro                               | Ação               |
| ---------------------------------- | ------------------ |
| Contact não encontrado             | log + abort        |
| User sem telefone                  | log + abort        |
| Contato do vendedor não encontrado | log + abort        |
| Falha envio mensagem               | retry simples (1x) |

---

## 🚀 10. Checklist de Implementação

### Backend

* [ ] Criar estrutura Node.js
* [ ] Configurar `.env` (PIT_TOKEN, USER_ID_CENTRAL)
* [ ] Criar endpoint `/webhook/notify-lead`
* [ ] Implementar:

  * [ ] getContact
  * [ ] getUser
  * [ ] searchContactByPhone
  * [ ] updateOwner
  * [ ] sendMessage
* [ ] Criar logger JSON
* [ ] Testar fluxo completo

---

### GHL

* [ ] Criar Workflow Trigger (já feito ✅)
* [ ] Adicionar webhook:

```
POST https://seu-dominio.com/webhook/notify-lead
```

---

### Infra

* [ ] Subir VPS
* [ ] Configurar Nginx
* [ ] Rodar com PM2
* [ ] SSL (Certbot)

---

## 🔮 11. Evoluções Futuras (recomendado)

* Multi-tenant (baseado no seu projeto portais-leads)
* Fila com Redis (BullMQ)
* Retry inteligente
* Dashboard de logs
* Configuração por cliente
* Cache de usuários

---

## ⚠️ Insight importante (baseado no seu cenário)

Essa abordagem resolve o problema porque:

👉 No GoHighLevel
o envio de mensagem depende de:

> **quem é o owner do contato no momento do envio**

Você está basicamente:

✔ "enganando" o sistema de forma controlada
✔ garantindo consistência
✔ mantendo 100% dentro da infra atual

---