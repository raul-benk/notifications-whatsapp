import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../');
const STATE_FILE = path.join(ROOT_DIR, 'logs', 'idempotency-state.json');

let loaded = false;
let state = { records: {} };
let queue = Promise.resolve();

function normalizeObject(value) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeObject(item));
  }

  if (value && typeof value === 'object') {
    const output = {};
    const keys = Object.keys(value).sort();
    for (const key of keys) {
      output[key] = normalizeObject(value[key]);
    }
    return output;
  }

  return value;
}

function stableStringify(input) {
  return JSON.stringify(normalizeObject(input));
}

function hashValue(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function nowMs() {
  return Date.now();
}

function minutesToMs(minutes) {
  return Math.max(1, Number(minutes) || 1) * 60 * 1000;
}

async function saveState() {
  await fs.ensureDir(path.dirname(STATE_FILE));
  await fs.writeJson(STATE_FILE, state, { spaces: 2 });
}

async function loadState() {
  if (loaded) return;

  await fs.ensureDir(path.dirname(STATE_FILE));
  const exists = await fs.pathExists(STATE_FILE);

  if (!exists) {
    state = { records: {} };
    await saveState();
    loaded = true;
    return;
  }

  try {
    const parsed = await fs.readJson(STATE_FILE);
    state = parsed && typeof parsed === 'object' ? parsed : { records: {} };
    if (!state.records || typeof state.records !== 'object') {
      state.records = {};
    }
  } catch {
    state = { records: {} };
  }

  loaded = true;
}

function cleanupRecords() {
  const completedWindowMs = minutesToMs(env.IDEMPOTENCY_WINDOW_MINUTES);
  const pendingTimeoutMs = minutesToMs(env.IDEMPOTENCY_PENDING_TIMEOUT_MINUTES);
  const now = nowMs();

  for (const [key, record] of Object.entries(state.records)) {
    if (!record || typeof record !== 'object') {
      delete state.records[key];
      continue;
    }

    const updatedAtMs = Date.parse(record.updatedAt || record.createdAt || 0);

    if (!Number.isFinite(updatedAtMs) || updatedAtMs <= 0) {
      delete state.records[key];
      continue;
    }

    if (record.status === 'completed' && now - updatedAtMs > completedWindowMs) {
      delete state.records[key];
      continue;
    }

    if (record.status === 'pending' && now - updatedAtMs > pendingTimeoutMs) {
      delete state.records[key];
    }
  }
}

function withQueue(fn) {
  queue = queue.then(fn, fn);
  return queue;
}

export function buildIdempotencyKey({ contactId, payload }) {
  const explicit = payload?.idempotencyKey || payload?.idempotency_key || payload?.eventId;

  if (typeof explicit === 'string' && explicit.trim()) {
    return explicit.trim();
  }

  const workflowId = payload?.workflow?.id || payload?.workflowId || 'no-workflow';
  const normalizedPayload = stableStringify(payload || {});
  const payloadHash = hashValue(normalizedPayload);

  return `${workflowId}:${contactId}:${payloadHash}`;
}

export async function beginEventProcessing(key) {
  if (!env.IDEMPOTENCY_ENABLED) {
    return { accepted: true, mode: 'disabled' };
  }

  return withQueue(async () => {
    await loadState();
    cleanupRecords();

    const current = state.records[key];

    if (current?.status === 'completed') {
      return {
        accepted: false,
        reason: 'already_processed',
        processedAt: current.updatedAt,
      };
    }

    if (current?.status === 'pending') {
      return {
        accepted: false,
        reason: 'in_progress',
        startedAt: current.createdAt,
      };
    }

    const nowIso = new Date().toISOString();
    state.records[key] = {
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await saveState();

    return { accepted: true, mode: 'pending_created' };
  });
}

export async function markEventProcessed(key, metadata = {}) {
  if (!env.IDEMPOTENCY_ENABLED) return;

  await withQueue(async () => {
    await loadState();
    cleanupRecords();

    const nowIso = new Date().toISOString();
    state.records[key] = {
      status: 'completed',
      createdAt: state.records[key]?.createdAt || nowIso,
      updatedAt: nowIso,
      metadata,
    };

    await saveState();
  });
}

export async function markEventFailed(key) {
  if (!env.IDEMPOTENCY_ENABLED) return;

  await withQueue(async () => {
    await loadState();
    cleanupRecords();

    if (state.records[key]?.status === 'pending') {
      delete state.records[key];
      await saveState();
    }
  });
}
