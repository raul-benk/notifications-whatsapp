import { env } from '../config/env.js';
import {
  createConversation,
  getContact,
  getUser,
  searchContactByPhone,
  searchConversation,
  sendMessage,
  updateContactOwner,
} from './ghlService.js';
import { normalizeBrazilPhone } from '../utils/phone.js';
import { getCustomFieldValue } from '../utils/customField.js';
import { AppError } from '../utils/errors.js';

function extractEntityId(entity) {
  const candidates = [entity?.id, entity?._id, entity?.contactId, entity?.userId];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }

  return null;
}

function extractAssignedUserId(contact) {
  const assigned = contact?.assignedTo ?? contact?.assignedUserId ?? contact?.userId;

  if (typeof assigned === 'string' && assigned.trim()) {
    return assigned.trim();
  }

  if (Array.isArray(assigned) && assigned.length > 0) {
    const first = assigned[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object') return extractEntityId(first);
  }

  if (assigned && typeof assigned === 'object') {
    return extractEntityId(assigned);
  }

  return null;
}

function extractSellerUserIdFromWebhookPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;

  const directKeys = [
    'assignedTo',
    'assigned_to',
    'userId',
    'user_id',
    'ownerId',
    'owner_id',
    'responsavelId',
    'responsavel_id',
  ];

  for (const key of directKeys) {
    const value = payload[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  const nestedCandidates = [
    payload.contact,
    payload.lead,
    payload.owner,
    payload.user,
    payload.triggerData,
    payload.customData,
  ];

  for (const item of nestedCandidates) {
    if (!item || typeof item !== 'object') continue;
    const nested = extractSellerUserIdFromWebhookPayload(item);
    if (nested) return nested;
  }

  return null;
}

function extractUserPhone(user) {
  const phone = user?.phone || user?.mobilePhone || user?.mobile || user?.whatsapp;
  return typeof phone === 'string' ? phone : null;
}

function extractContactPhone(contact) {
  const phone = contact?.phone || contact?.mobilePhone || contact?.mobile || contact?.whatsapp;
  return typeof phone === 'string' ? phone : '';
}

function extractLocationId(contact, webhookPayload) {
  const candidates = [
    env.GHL_LOCATION_ID,
    webhookPayload?.locationId,
    webhookPayload?.location_id,
    webhookPayload?.location?.id,
    webhookPayload?.location?.locationId,
    contact?.locationId,
    contact?.location?.id,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }

  return null;
}

function extractContactName(contact) {
  if (typeof contact?.name === 'string' && contact.name.trim()) {
    return contact.name.trim();
  }

  const firstName = contact?.firstName || contact?.first_name || '';
  const lastName = contact?.lastName || contact?.last_name || '';
  const fullName = `${firstName} ${lastName}`.trim();

  return fullName || 'Não informado';
}

function extractUserName(user) {
  if (typeof user?.name === 'string' && user.name.trim()) {
    return user.name.trim();
  }

  const firstName = user?.firstName || user?.first_name || '';
  const lastName = user?.lastName || user?.last_name || '';
  const fullName = `${firstName} ${lastName}`.trim();

  return fullName || 'Não informado';
}

function extractVehicle(contact, webhookPayload) {
  const fromCustomField = getCustomFieldValue(contact, env.VEHICLE_CUSTOM_FIELD_KEY);
  if (typeof fromCustomField === 'string' && fromCustomField.trim()) {
    return fromCustomField.trim();
  }

  const fallbackKeys = ['Veículo de Interesse', 'Carro de interesse!', 'Modelo do Veículo'];

  for (const key of fallbackKeys) {
    const value = webhookPayload?.[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return 'Não informado';
}

function buildMessage(contact, user, webhookPayload) {
  const nome = extractContactName(contact);
  const telefone = extractContactPhone(contact) || webhookPayload?.phone || 'Não informado';
  const veiculo = extractVehicle(contact, webhookPayload);
  const responsavel = extractUserName(user);

  return [
    '🚨 NOVO LEAD - NOXCAR 🚨',
    '',
    `📌 Cliente: ${nome}`,
    `🚗 Interesse: ${veiculo}`,
    `📞 Telefone: ${telefone}`,
    `👤 Responsável: ${responsavel}`,
    '',
    '⚡ Favor realizar o contato o quanto antes!',
  ].join('\n');
}

function pickBestSellerContact(contacts, normalizedPhone) {
  if (!Array.isArray(contacts) || contacts.length === 0) {
    return null;
  }

  const exactMatch = contacts.find((item) => {
    const itemPhone = normalizeBrazilPhone(extractContactPhone(item));
    return itemPhone && itemPhone === normalizedPhone;
  });

  return exactMatch || contacts[0];
}

async function sendMessageWithRetry(payload) {
  const maxAttempts = Math.max(1, env.SEND_MESSAGE_RETRY_COUNT + 1);
  const baseDelayMs = Math.max(0, Number(env.SEND_MESSAGE_RETRY_BASE_DELAY_MS) || 0);
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await sendMessage(payload);
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts) break;

      if (baseDelayMs > 0) {
        const delayMs = baseDelayMs * 2 ** (attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw new AppError('Falha ao enviar mensagem após tentativas', 502, {
    attempts: maxAttempts,
    cause: lastError?.message || null,
    details: lastError?.details || null,
  });
}

export async function processLeadNotification({ contactId, webhookPayload }) {
  const leadContact = await getContact(contactId);
  const leadContactId = extractEntityId(leadContact) || contactId;
  const locationId = extractLocationId(leadContact, webhookPayload);

  if (!leadContact) {
    throw new AppError('Contato do lead não encontrado', 404, { contactId });
  }

  const sellerUserId =
    extractAssignedUserId(leadContact) || extractSellerUserIdFromWebhookPayload(webhookPayload);
  if (!sellerUserId) {
    throw new AppError('Lead sem usuário responsável (assignedTo)', 400, {
      leadContactId,
      assignedTo: leadContact?.assignedTo || null,
    });
  }

  const sellerUser = await getUser(sellerUserId);
  const sellerPhoneRaw = extractUserPhone(sellerUser);
  const normalizedSellerPhone = normalizeBrazilPhone(sellerPhoneRaw);

  if (!normalizedSellerPhone) {
    throw new AppError('Usuário responsável sem telefone válido', 400, {
      sellerUserId,
      sellerPhoneRaw,
    });
  }

  const sellerContacts = await searchContactByPhone(normalizedSellerPhone, locationId);
  const sellerContact = pickBestSellerContact(sellerContacts, normalizedSellerPhone);

  if (!sellerContact) {
    throw new AppError('Contato do vendedor não encontrado', 404, {
      sellerUserId,
      normalizedSellerPhone,
    });
  }

  const sellerContactId = extractEntityId(sellerContact);

  if (!sellerContactId) {
    throw new AppError('Contato do vendedor sem ID válido', 500, {
      sellerUserId,
      normalizedSellerPhone,
    });
  }

  await updateContactOwner(sellerContactId, env.USER_ID_CENTRAL, locationId);

  let conversationId = null;

  if (env.CREATE_CONVERSATION_IF_MISSING) {
    const conversations = await searchConversation(sellerContactId, locationId);
    const existing = Array.isArray(conversations) ? conversations[0] : null;

    if (existing) {
      conversationId = extractEntityId(existing);
    } else {
      const created = await createConversation(sellerContactId, locationId);
      conversationId = extractEntityId(created);
    }
  }

  const message = buildMessage(leadContact, sellerUser, webhookPayload);

  await sendMessageWithRetry({
    contactId: sellerContactId,
    message,
    conversationId,
    locationId,
  });

  return {
    leadContactId,
    locationId,
    sellerUserId,
    sellerContactId,
    sellerPhone: normalizedSellerPhone,
    conversationId,
    messagePreview: message,
  };
}
