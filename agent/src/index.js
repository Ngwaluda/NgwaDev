import 'dotenv/config';
import express from 'express';
import { z } from 'zod';
import OpenAI from 'openai';
import { connectDatabase, query } from './config/database.js';
import { heuristicAnalysis } from './analyzers/heuristics.js';
import { buildAnalysisPrompt } from './prompts/rootCause.js';
import logger from './utils/logger.js';

const PORT = process.env.PORT || 5000;
const app = express();
app.use(express.json({ limit: '4mb' }));

// ─── OpenAI Client ───────────────────────────────────────────────────────────
let openai = null;
if (process.env.AI_MODE !== 'local' && process.env.OPENAI_API_KEY) {
  openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

// ─── Health ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'denison-agent',
    mode: process.env.AI_MODE || 'openai',
    llmAvailable: !!openai || process.env.AI_MODE === 'local',
    timestamp: new Date().toISOString(),
  });
});

// ─── Analysis Endpoint ────────────────────────────────────────────────────────
const requestSchema = z.object({
  deploymentId: z.string().uuid(),
  serviceId: z.string().uuid(),
  requestedBy: z.string().uuid(),
});

app.post('/analyze', async (req, res) => {
  try {
    const { deploymentId, serviceId, requestedBy } = requestSchema.parse(req.body);

    logger.info({ deploymentId, serviceId }, 'Starting AI root cause analysis');

    // Fetch deployment context
    const { rows: [deployment] } = await query(
      `SELECT d.*, s.name as service_name, s.environment
       FROM deployments d
       JOIN services s ON s.id = d.service_id
       WHERE d.id = $1`,
      [deploymentId],
    );

    if (!deployment) {
      return res.status(404).json({ error: 'Deployment not found' });
    }

    // Fetch relevant logs (error/warn level, within deployment window)
    const startTime = deployment.started_at || new Date(Date.now() - 30 * 60 * 1000);
    const endTime = deployment.finished_at || new Date();

    const { rows: logs } = await query(
      `SELECT level, message, logged_at, metadata
       FROM logs
       WHERE service_id = $1
         AND logged_at BETWEEN $2 AND $3
         AND level IN ('error', 'fatal', 'warn')
       ORDER BY logged_at DESC
       LIMIT 100`,
      [serviceId, startTime, endTime],
    );

    // Fetch recent metrics during the failure window
    const { rows: metrics } = await query(
      `SELECT metric_type, AVG(value) as avg_value, MAX(value) as max_value
       FROM metrics
       WHERE service_id = $1
         AND recorded_at BETWEEN $2 AND $3
       GROUP BY metric_type`,
      [serviceId, startTime, endTime],
    );

    let analysis;

    const canUseLLM = !!openai || process.env.AI_MODE === 'local';
    if (canUseLLM) {
      try {
        analysis = await runLLMAnalysis({
          deployment,
          logs,
          metrics,
          aiMode: process.env.AI_MODE,
        });
      } catch (err) {
        logger.warn(
          { err: { message: err?.message, status: err?.status, code: err?.code } },
          'LLM analysis failed — falling back to heuristics',
        );
        analysis = heuristicAnalysis({ deployment, logs, metrics });
      }
    } else {
      logger.warn('No LLM available — using heuristic analysis');
      analysis = heuristicAnalysis({ deployment, logs, metrics });
    }

    // Persist result
    const { rows: [saved] } = await query(
      `INSERT INTO analysis_results
         (deployment_id, requested_by, summary, probable_cause, recommended_action, severity, raw_response)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        deploymentId,
        requestedBy,
        analysis.summary,
        analysis.probable_cause,
        analysis.recommended_action,
        analysis.severity,
        JSON.stringify(analysis),
      ],
    );

    logger.info({ analysisId: saved.id }, 'Analysis complete');
    res.json({ analysisId: saved.id, ...analysis });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: err.issues });
    }
    logger.error({ err }, 'Analysis failed');
    res.status(500).json({ error: 'Analysis failed', message: err.message });
  }
});

// ─── LLM Inference ───────────────────────────────────────────────────────────
async function runLLMAnalysis({ deployment, logs, metrics, aiMode }) {
  const prompt = buildAnalysisPrompt({ deployment, logs, metrics });

  let rawContent;

  if (aiMode === 'local') {
    // Ollama-compatible API
    const resp = await fetch(`${process.env.LOCAL_LLM_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3',
        prompt: `${prompt.system}\n\n${prompt.user}`,
        stream: false,
        format: 'json',
      }),
    });
    const data = await resp.json();
    rawContent = data.response;
  } else {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
      max_tokens: 1000,
    });
    rawContent = response.choices[0].message.content;
  }

  const parsed = JSON.parse(rawContent);
  return {
    summary: parsed.summary || 'Analysis complete',
    probable_cause: parsed.probable_cause || 'Unknown',
    recommended_action: parsed.recommended_action || 'Review logs manually',
    severity: parsed.severity || 'warning',
    confidence: parsed.confidence || 0.7,
    raw: parsed,
  };
}

// ─── Start ────────────────────────────────────────────────────────────────────
async function bootstrap() {
  await connectDatabase();

  app.listen(PORT, () => {
    logger.info(`🤖 Denison AI Agent running on port ${PORT}`);
    logger.info(`🧠 Mode: ${process.env.AI_MODE || 'openai'}`);
  });
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to bootstrap Denison agent');
  process.exit(1);
});
