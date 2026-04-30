import logger from '../utils/logger.js';

/**
 * Send a notification through configured channels.
 * Channels array shape: [{ type: 'slack', webhook: '...' }, { type: 'email', to: '...' }]
 */
export async function sendNotification({ channels = [], title, body, severity }) {
  for (const channel of channels) {
    try {
      if (channel.type === 'slack') await sendSlack(channel.webhook, title, body, severity);
      if (channel.type === 'email') await sendEmail(channel.to, title, body);
    } catch (err) {
      logger.error({ err, channel }, 'Notification delivery failed');
    }
  }
}

async function sendSlack(webhookUrl, title, body, severity) {
  const colors = { critical: '#e74c3c', warning: '#f59e0b', info: '#3b82f6' };
  const payload = {
    attachments: [{
      color: colors[severity] || '#888',
      title: `[Denison] ${title}`,
      text: body,
      footer: 'Denison Observability Platform',
      ts: Math.floor(Date.now() / 1000),
    }],
  };
  const resp = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(`Slack returned ${resp.status}`);
}

async function sendEmail(to, subject, body) {
  // Uses nodemailer in a real implementation; stubbed here
  logger.info({ to, subject }, 'Email notification (stubbed)');
}
