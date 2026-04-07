# 📄 GHL API Reference — Microserviço de Notificação Interna

## 🎯 Contexto

Este documento centraliza os principais endpoints da API do GoHighLevel utilizados no microserviço de notificação de novos leads via WhatsApp (SMS gateway).

---

## 🔐 Autenticação

### Base URL

```
https://services.leadconnectorhq.com
```

### Headers obrigatórios

```json
{
  "Authorization": "Bearer {PIT_TOKEN}",
  "Version": "2021-07-28",
  "Content-Type": "application/json"
}
```

---

# 👤 1. Buscar Contato (Lead)

### Endpoint

```
GET /contacts/{contactId}
```

### Documentação

[https://marketplace.gohighlevel.com/docs/ghl/contacts/get-contact](https://marketplace.gohighlevel.com/docs/ghl/contacts/get-contact)

### Uso

* Obter:

  * Nome
  * Telefone
  * Custom Fields
  * Usuário responsável (`assignedTo`)

### Observações

* Validar campo:

  * `assignedTo` → userId do vendedor
* Custom fields vêm como array (precisa mapear)

---

# 👨‍💼 2. Buscar Usuário (Vendedor)

### Endpoint

```
GET /users/{userId}
```

### Documentação

[https://marketplace.gohighlevel.com/docs/ghl/users/get-user](https://marketplace.gohighlevel.com/docs/ghl/users/get-user)

### Uso

* Obter:

  * Nome do vendedor
  * Telefone

### Observações

* Telefone será usado para localizar o contato correspondente

---

# 🔎 3. Buscar Contato pelo Telefone (Vendedor)

### Endpoint

```
POST /contacts/search
```

### Documentação

[https://marketplace.gohighlevel.com/docs/ghl/contacts/search-contacts-advanced](https://marketplace.gohighlevel.com/docs/ghl/contacts/search-contacts-advanced)

### Exemplo de Body

```json
{
  "query": "+554799999999"
}
```

### Uso

* Encontrar o contato correspondente ao usuário (vendedor)

### Observações

* Normalizar telefone antes da busca
* Pode retornar múltiplos resultados → pegar o mais relevante

---

# 🔄 4. Atualizar Contato (Ownership)

### Endpoint

```
PUT /contacts/{contactId}
```

### Documentação

[https://marketplace.gohighlevel.com/docs/ghl/contacts/update-contact](https://marketplace.gohighlevel.com/docs/ghl/contacts/update-contact)

### Exemplo de Body

```json
{
  "assignedTo": "{USER_ID_CENTRAL}"
}
```

### Uso

* Reatribuir o contato do vendedor para o usuário central

### Observações

* Necessário para garantir envio pelo número correto
* Alteração ocorre em tempo real

---

# 💬 5. Buscar Conversa

### Endpoint

```
GET /conversations/search?contactId={contactId}
```

### Documentação

[https://marketplace.gohighlevel.com/docs/ghl/conversations/search-conversation](https://marketplace.gohighlevel.com/docs/ghl/conversations/search-conversation)

### Uso

* Verificar se já existe conversa com o contato

### Observações

* Se não existir → criar nova conversa

---

# 💬 6. Criar Conversa

### Endpoint

```
POST /conversations/
```

### Documentação

[https://marketplace.gohighlevel.com/docs/ghl/conversations/create-conversation](https://marketplace.gohighlevel.com/docs/ghl/conversations/create-conversation)

### Exemplo de Body

```json
{
  "contactId": "{contactId}"
}
```

### Uso

* Criar thread de conversa antes de enviar mensagem (se necessário)

---

# 📩 7. Enviar Mensagem (SMS → WhatsApp)

### Endpoint

```
POST /conversations/messages
```

### Documentação

[https://marketplace.gohighlevel.com/docs/ghl/conversations/send-a-new-message](https://marketplace.gohighlevel.com/docs/ghl/conversations/send-a-new-message)

### Exemplo de Body

```json
{
  "type": "SMS",
  "contactId": "{contactId}",
  "message": "Texto da mensagem"
}
```

### Uso

* Enviar notificação para o vendedor

### Observações

* Pode exigir `conversationId` dependendo do cenário
* Validar comportamento no ambiente real

---

# 🧩 8. Listar Custom Fields

### Endpoint

```
GET /custom-fields
```

### Documentação

[https://marketplace.gohighlevel.com/docs/ghl/locations/get-custom-fields](https://marketplace.gohighlevel.com/docs/ghl/locations/get-custom-fields)

### Uso

* Identificar o campo:

  * `veiculo_de_interesse`

### Observações

* Pode ser necessário usar ID ao invés do nome

---

# ⚠️ Boas Práticas

## 🔹 Normalização de telefone (Brasil)

Antes de buscar contato:

* Remover espaços
* Remover caracteres especiais
* Garantir formato:

```
+55DDDNÚMERO
```

---

## 🔹 Ordem recomendada de execução

1. Buscar contato (lead)
2. Obter userId (assignedTo)
3. Buscar usuário
4. Obter telefone do vendedor
5. Buscar contato do vendedor
6. Atualizar owner → usuário central
7. Buscar/criar conversa
8. Enviar mensagem

---

## 🔹 Logs obrigatórios

Registrar:

* contactId
* userId
* sellerPhone
* status envio
* erros

---
