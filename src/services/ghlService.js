import axios from 'axios';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const ghlClient = axios.create({
  baseURL: env.GHL_BASE_URL,
  timeout: 15000,
  headers: {
    Authorization: `Bearer ${env.GHL_PIT_TOKEN}`,
    Version: env.GHL_API_VERSION,
    'Content-Type': 'application/json',
  },
});

function withLocation(locationId, config = {}) {
  if (!locationId) return config;

  return {
    ...config,
    headers: {
      ...(config.headers || {}),
      LocationId: locationId,
    },
  };
}

function normalizeError(error, fallbackMessage) {
  const statusCode = error?.response?.status || 500;
  const details = {
    message: error?.message || fallbackMessage,
    response: error?.response?.data || null,
    endpoint: error?.config?.url || null,
    method: error?.config?.method || null,
  };

  return new AppError(fallbackMessage, statusCode, details);
}

function unwrapEntity(data, candidates) {
  for (const key of candidates) {
    if (data?.[key]) return data[key];
    if (data?.data?.[key]) return data.data[key];
  }

  return data?.data || data;
}

export async function getContact(contactId) {
  try {
    const { data } = await ghlClient.get(`/contacts/${contactId}`);
    return unwrapEntity(data, ['contact']);
  } catch (error) {
    throw normalizeError(error, 'Falha ao buscar contato do lead no GHL');
  }
}

export async function getUser(userId) {
  try {
    const { data } = await ghlClient.get(`/users/${userId}`);
    return unwrapEntity(data, ['user']);
  } catch (error) {
    throw normalizeError(error, 'Falha ao buscar usuário responsável no GHL');
  }
}

export async function searchContactByPhone(phone, locationId) {
  try {
    const body = {
      query: phone,
      page: 1,
      pageLimit: 20,
    };
    if (locationId) body.locationId = locationId;

    const { data } = await ghlClient.post('/contacts/search', body, withLocation(locationId));
    const contacts = unwrapEntity(data, ['contacts']);
    return Array.isArray(contacts) ? contacts : [];
  } catch (error) {
    throw normalizeError(error, 'Falha ao buscar contato do vendedor por telefone');
  }
}

export async function updateContactOwner(contactId, userIdCentral, locationId) {
  try {
    const { data } = await ghlClient.put(
      `/contacts/${contactId}`,
      { assignedTo: userIdCentral },
      withLocation(locationId),
    );
    return data;
  } catch (error) {
    throw normalizeError(error, 'Falha ao atualizar owner do contato');
  }
}

export async function searchConversation(contactId, locationId) {
  try {
    const { data } = await ghlClient.get('/conversations/search', {
      params: {
        contactId,
        ...(locationId ? { locationId } : {}),
      },
      ...(withLocation(locationId)),
    });
    const conversations = unwrapEntity(data, ['conversations']);
    return Array.isArray(conversations) ? conversations : [];
  } catch (error) {
    throw normalizeError(error, 'Falha ao buscar conversa do contato');
  }
}

export async function createConversation(contactId, locationId) {
  try {
    const body = {
      contactId,
      ...(locationId ? { locationId } : {}),
    };
    const { data } = await ghlClient.post('/conversations/', body, withLocation(locationId));
    return unwrapEntity(data, ['conversation']);
  } catch (error) {
    throw normalizeError(error, 'Falha ao criar conversa para o contato');
  }
}

export async function sendMessage({ contactId, message, conversationId, locationId }) {
  try {
    const payload = {
      type: 'SMS',
      contactId,
      message,
      ...(locationId ? { locationId } : {}),
    };

    if (conversationId) {
      payload.conversationId = conversationId;
    }

    const { data } = await ghlClient.post(
      '/conversations/messages',
      payload,
      withLocation(locationId),
    );
    return data;
  } catch (error) {
    throw normalizeError(error, 'Falha ao enviar mensagem no GHL');
  }
}
