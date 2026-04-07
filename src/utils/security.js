import crypto from 'crypto';

function safeCompare(a, b) {
  const aBuffer = Buffer.from(String(a || ''), 'utf8');
  const bBuffer = Buffer.from(String(b || ''), 'utf8');

  if (aBuffer.length !== bBuffer.length) return false;

  return crypto.timingSafeEqual(aBuffer, bBuffer);
}

function getHeaderValue(headerValue) {
  if (Array.isArray(headerValue)) return headerValue[0] || '';
  return typeof headerValue === 'string' ? headerValue : '';
}

export function isWebhookAuthorized(req, webhookSecret) {
  if (!webhookSecret) return true;

  const headerSecret = getHeaderValue(req.headers['x-webhook-secret']);
  const authHeader = getHeaderValue(req.headers.authorization);
  const queryToken = typeof req.query?.token === 'string' ? req.query.token : '';

  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : authHeader;

  return (
    safeCompare(headerSecret, webhookSecret) ||
    safeCompare(bearerToken, webhookSecret) ||
    safeCompare(queryToken, webhookSecret)
  );
}

export function sanitizeHeaders(headers = {}) {
  const blocked = new Set(['authorization', 'x-webhook-secret']);
  const sanitized = {};

  for (const [key, value] of Object.entries(headers)) {
    if (blocked.has(String(key).toLowerCase())) {
      sanitized[key] = '***';
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}
