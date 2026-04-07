import { env, validateRuntimeConfig } from '../config/env.js';
import { processLeadNotification } from '../services/notificationService.js';
import { logError, logWebhookEvent } from '../utils/logger.js';
import { extractContactId } from '../utils/payload.js';
import { isWebhookAuthorized, sanitizeHeaders } from '../utils/security.js';
import {
  beginEventProcessing,
  buildIdempotencyKey,
  markEventFailed,
  markEventProcessed,
} from '../utils/idempotency.js';

function sanitizeQuery(query = {}) {
  const output = {};

  for (const [key, value] of Object.entries(query)) {
    output[key] = String(key).toLowerCase() === 'token' ? '***' : value;
  }

  return output;
}

export async function notifyLeadWebhook(req, res) {
  const payload = req.body || {};
  const contactId = extractContactId(payload);
  const query = sanitizeQuery(req.query || {});

  const baseEvent = {
    method: req.method,
    path: `${req.baseUrl || ''}${req.path || ''}` || req.path,
    query,
    headers: sanitizeHeaders(req.headers),
    body: payload,
    detectedContactId: contactId,
  };

  if (!isWebhookAuthorized(req, env.WEBHOOK_SECRET)) {
    await logWebhookEvent({
      ...baseEvent,
      status: 'unauthorized',
      reason: 'WEBHOOK_SECRET inválido ou ausente',
    });

    return res.status(401).json({
      ok: false,
      error: 'Não autorizado',
    });
  }

  if (!contactId) {
    await logWebhookEvent({
      ...baseEvent,
      status: 'invalid_payload',
      reason: 'contactId/contact_id ausente',
    });

    return res.status(400).json({
      ok: false,
      error: 'Payload sem contactId/contact_id',
    });
  }

  const runtimeConfig = validateRuntimeConfig();

  if (!runtimeConfig.ok) {
    await logWebhookEvent({
      ...baseEvent,
      status: 'config_error',
      missing: runtimeConfig.missing,
    });

    await logError({
      error: 'Configuração obrigatória ausente',
      missing: runtimeConfig.missing,
      payload,
      contactId,
    });

    return res.status(500).json({
      ok: false,
      error: 'Configuração do serviço incompleta',
      missing: runtimeConfig.missing,
    });
  }

  const idempotencyKey = buildIdempotencyKey({ contactId, payload });
  const idem = await beginEventProcessing(idempotencyKey);

  if (!idem.accepted) {
    await logWebhookEvent({
      ...baseEvent,
      status: 'duplicate_ignored',
      idempotencyKey,
      reason: idem.reason,
    });

    return res.status(200).json({
      ok: true,
      duplicated: true,
      reason: idem.reason,
      idempotencyKey,
    });
  }

  try {
    const result = await processLeadNotification({
      contactId,
      webhookPayload: payload,
    });

    await markEventProcessed(idempotencyKey, {
      contactId,
      sellerContactId: result?.sellerContactId || null,
    });

    await logWebhookEvent({
      ...baseEvent,
      status: 'success',
      idempotencyKey,
      result,
    });

    return res.status(200).json({
      ok: true,
      message: 'Webhook processado com sucesso',
      idempotencyKey,
      result,
    });
  } catch (error) {
    const statusCode = Number(error?.statusCode) || 500;
    await markEventFailed(idempotencyKey);

    await logError({
      error: error?.message || 'Falha desconhecida',
      statusCode,
      details: error?.details || null,
      payload,
      contactId,
    });

    await logWebhookEvent({
      ...baseEvent,
      status: 'error',
      idempotencyKey,
      error: error?.message || 'Falha desconhecida',
      details: error?.details || null,
    });

    return res.status(statusCode).json({
      ok: false,
      error: error?.message || 'Erro interno',
      details: error?.details || null,
    });
  }
}
