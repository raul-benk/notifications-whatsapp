import dotenv from 'dotenv';

dotenv.config();

function readBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).toLowerCase() === 'true';
}

function readNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: readNumber(process.env.PORT, 1239),
  HOST: process.env.HOST || '0.0.0.0',
  GHL_BASE_URL: process.env.GHL_BASE_URL || 'https://services.leadconnectorhq.com',
  GHL_API_VERSION: process.env.GHL_API_VERSION || '2021-07-28',
  GHL_LOCATION_ID: process.env.GHL_LOCATION_ID || '',
  GHL_PIT_TOKEN: process.env.GHL_PIT_TOKEN || '',
  USER_ID_CENTRAL: process.env.USER_ID_CENTRAL || '',
  WEBHOOK_SECRET: process.env.WEBHOOK_SECRET || '',
  IDEMPOTENCY_ENABLED: readBoolean(process.env.IDEMPOTENCY_ENABLED, true),
  IDEMPOTENCY_WINDOW_MINUTES: readNumber(process.env.IDEMPOTENCY_WINDOW_MINUTES, 120),
  IDEMPOTENCY_PENDING_TIMEOUT_MINUTES: readNumber(
    process.env.IDEMPOTENCY_PENDING_TIMEOUT_MINUTES,
    10,
  ),
  VEHICLE_CUSTOM_FIELD_KEY: process.env.VEHICLE_CUSTOM_FIELD_KEY || 'veiculo_de_interesse',
  CREATE_CONVERSATION_IF_MISSING: readBoolean(process.env.CREATE_CONVERSATION_IF_MISSING, true),
  SEND_MESSAGE_RETRY_COUNT: readNumber(process.env.SEND_MESSAGE_RETRY_COUNT, 1),
  SEND_MESSAGE_RETRY_BASE_DELAY_MS: readNumber(process.env.SEND_MESSAGE_RETRY_BASE_DELAY_MS, 500),
};

export function validateRuntimeConfig() {
  const missing = [];

  if (!env.GHL_PIT_TOKEN) missing.push('GHL_PIT_TOKEN');
  if (!env.USER_ID_CENTRAL) missing.push('USER_ID_CENTRAL');

  return {
    ok: missing.length === 0,
    missing,
  };
}
