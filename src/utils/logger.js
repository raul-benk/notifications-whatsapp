import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../');
const LOG_DIR = path.join(ROOT_DIR, 'logs');

export const LOG_FILES = {
  webhookEvents: path.join(LOG_DIR, 'webhook-events.json'),
  errors: path.join(LOG_DIR, 'errors.json'),
};

async function ensureLogFiles() {
  await fs.ensureDir(LOG_DIR);

  const files = Object.values(LOG_FILES);

  for (const filePath of files) {
    const exists = await fs.pathExists(filePath);
    if (!exists) {
      await fs.writeJson(filePath, [], { spaces: 2 });
    }
  }
}

async function appendJsonArray(filePath, payload) {
  await ensureLogFiles();

  let current = [];

  try {
    const read = await fs.readJson(filePath);
    if (Array.isArray(read)) {
      current = read;
    }
  } catch {
    current = [];
  }

  current.push(payload);
  await fs.writeJson(filePath, current, { spaces: 2 });
}

export async function logWebhookEvent(event) {
  const record = {
    timestamp: new Date().toISOString(),
    ...event,
  };

  await appendJsonArray(LOG_FILES.webhookEvents, record);
}

export async function logError(errorRecord) {
  const record = {
    timestamp: new Date().toISOString(),
    ...errorRecord,
  };

  await appendJsonArray(LOG_FILES.errors, record);
}
