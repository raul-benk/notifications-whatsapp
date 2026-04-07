import { createApp } from './src/app.js';
import { env } from './src/config/env.js';

const app = createApp();

app.listen(env.PORT, env.HOST, () => {
  console.log(`Servidor iniciado em http://${env.HOST}:${env.PORT}`);
  console.log('Health: GET /health');
  console.log('Webhook: POST /webhook/notify-lead');
});
