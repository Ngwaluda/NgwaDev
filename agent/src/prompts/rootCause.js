/**
 * Builds the structured prompt for the AI root cause analysis.
 * Designed to elicit a JSON-formatted, actionable SRE-quality response.
 */
export function buildAnalysisPrompt({ deployment, logs, metrics }) {
  const logSnippet = logs
    .slice(0, 50)
    .map((l) => `[${l.logged_at}] ${l.level.toUpperCase()}: ${l.message}`)
    .join('\n');

  const metricsStr = metrics
    .map((m) => `  ${m.metric_type}: avg=${parseFloat(m.avg_value).toFixed(2)}, peak=${parseFloat(m.max_value).toFixed(2)}`)
    .join('\n');

  const system = `You are a senior Site Reliability Engineer (SRE) with 10+ years of experience debugging distributed systems, Kubernetes clusters, and cloud infrastructure. You analyze deployment failures and produce clear, actionable root cause reports for engineering teams.

Your response must be valid JSON and nothing else. Do not include markdown, preamble, or explanation outside the JSON object.`;

  const user = `Analyze the following failed deployment and produce a root cause report.

SERVICE: ${deployment.service_name}
ENVIRONMENT: ${deployment.environment}
VERSION: ${deployment.version}
BRANCH: ${deployment.branch || 'unknown'}
COMMIT: ${deployment.commit_sha || 'unknown'}
DEPLOYMENT STATUS: ${deployment.status}
STARTED: ${deployment.started_at}
FINISHED: ${deployment.finished_at}

METRICS DURING FAILURE WINDOW:
${metricsStr || '  (no metrics available)'}

ERROR LOGS (most recent 50 entries, newest first):
${logSnippet || '  (no error logs found)'}

Respond with this exact JSON structure:
{
  "summary": "One sentence describing what failed and the impact",
  "probable_cause": "The technical root cause in 2-4 sentences. Be specific about the system component, error type, and why it happened.",
  "recommended_action": "Step-by-step remediation: what the on-call engineer should do right now, in order. Number each step.",
  "severity": "critical | warning | info",
  "confidence": 0.0 to 1.0,
  "affected_components": ["list", "of", "components"],
  "prevention": "One sentence on how to prevent this in future"
}`;

  return { system, user };
}
