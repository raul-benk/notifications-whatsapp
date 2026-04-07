import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 1239);
const HOST = process.env.HOST || '0.0.0.0';
const LOG_DIR = path.join(__dirname, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'webhook-events.json');

function ensureLogFile() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }

  if (!fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, '[]\n', 'utf8');
  }
}

function readEvents() {
  ensureLogFile();
  try {
    const raw = fs.readFileSync(LOG_FILE, 'utf8').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveEvent(event) {
  const events = readEvents();
  events.push(event);
  fs.writeFileSync(LOG_FILE, JSON.stringify(events, null, 2), 'utf8');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function parseJsonSafe(input) {
  if (!input || !input.trim()) return {};
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, { ok: true, service: 'webhook-capture' });
  }

  if (req.method === 'POST' && url.pathname === '/webhook/notify-lead') {
    let rawBody = '';

    req.on('data', (chunk) => {
      rawBody += chunk;
      if (rawBody.length > 1_000_000) {
        req.destroy();
      }
    });

    req.on('end', () => {
      const parsedBody = parseJsonSafe(rawBody);

      if (parsedBody === null) {
        return sendJson(res, 400, {
          ok: false,
          error: 'Invalid JSON body',
        });
      }

      const event = {
        receivedAt: new Date().toISOString(),
        method: req.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams.entries()),
        headers: req.headers,
        body: parsedBody,
      };

      try {
        saveEvent(event);
        return sendJson(res, 200, {
          ok: true,
          message: 'Webhook recebido e salvo.',
          savedAt: event.receivedAt,
          logFile: LOG_FILE,
        });
      } catch (error) {
        return sendJson(res, 500, {
          ok: false,
          error: 'Falha ao salvar evento',
          details: String(error && error.message ? error.message : error),
        });
      }
    });

    req.on('error', (error) => {
      return sendJson(res, 500, {
        ok: false,
        error: 'Falha ao processar body',
        details: String(error && error.message ? error.message : error),
      });
    });

    return;
  }

  return sendJson(res, 404, {
    ok: false,
    error: 'Not Found',
  });
});

server.listen(PORT, HOST, () => {
  ensureLogFile();
  console.log(`Webhook capture rodando em http://${HOST}:${PORT}`);
  console.log('Endpoint: POST /webhook/notify-lead');
  console.log('Health:   GET  /health');
  console.log(`Log file: ${LOG_FILE}`);
});
