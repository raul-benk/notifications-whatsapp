import { Router } from 'express';
import { notifyLeadWebhook } from '../controllers/webhookController.js';

const webhookRoutes = Router();

webhookRoutes.post('/notify-lead', notifyLeadWebhook);

export { webhookRoutes };
