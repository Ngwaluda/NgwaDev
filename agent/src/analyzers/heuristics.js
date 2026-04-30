/**
 * Rules-based heuristics fallback for when the LLM is unavailable.
 * Maps known Kubernetes/Docker error patterns to structured analysis responses.
 */

const PATTERNS = [
  {
    test: /OOMKill|Out of memory|memory limit exceeded/i,
    result: {
      summary: 'Container was OOMKilled — exceeded its memory limit and was forcefully terminated.',
      probable_cause:
        'The container exceeded its configured memory limit. This is often caused by a memory leak, an unexpected spike in traffic, or a memory limit that is too low for the workload.',
      recommended_action:
        '1. Check recent code changes for memory leaks (especially event listeners, unbounded caches, or stream misuse).\n2. Review the container memory limit in the deployment spec.\n3. Consider increasing the memory limit by 25% as a short-term fix.\n4. Profile memory usage with heap snapshots if a leak is suspected.',
      severity: 'critical',
      confidence: 0.85,
    },
  },
  {
    test: /CrashLoopBackOff|container is restarting/i,
    result: {
      summary: 'Container is in CrashLoopBackOff — it starts and immediately crashes, triggering repeated restarts.',
      probable_cause:
        'The process exits immediately after startup. Common causes include: uncaught exception during initialization, missing environment variable, failed database connection on startup, or a misconfigured health check.',
      recommended_action:
        '1. Run `kubectl logs <pod> --previous` to see the last crash log.\n2. Check that all required environment variables are set in the deployment spec.\n3. Verify database/cache connectivity from within the cluster.\n4. Review any recent changes to startup logic or dependency initialization.',
      severity: 'critical',
      confidence: 0.80,
    },
  },
  {
    test: /ImagePullBackOff|ErrImagePull|unauthorized|image not found/i,
    result: {
      summary: 'Kubernetes cannot pull the Docker image — the deployment is stalled at image pull.',
      probable_cause:
        'The container image cannot be retrieved from the registry. This is usually due to an incorrect image tag, a missing or expired registry credential, or the image was not successfully pushed in the CI pipeline.',
      recommended_action:
        '1. Verify the image tag exists in ECR/registry: `aws ecr describe-images --repository-name <repo>`.\n2. Check that the Kubernetes image pull secret is valid and up to date.\n3. Re-run the CI/CD pipeline and confirm the Docker push step succeeds.\n4. Check registry rate limits if using Docker Hub.',
      severity: 'critical',
      confidence: 0.90,
    },
  },
  {
    test: /connection refused|ECONNREFUSED|dial tcp.*i\/o timeout/i,
    result: {
      summary: 'Service cannot connect to a downstream dependency — connection refused or timed out.',
      probable_cause:
        'A required service (database, cache, or external API) is unreachable. This can be caused by a misconfigured service URL, a network policy blocking traffic, or the downstream service being down.',
      recommended_action:
        '1. Identify which connection is failing from the stack trace.\n2. Verify the target service is running: `kubectl get pods -n <namespace>`.\n3. Test connectivity from within the failing pod: `kubectl exec -it <pod> -- curl <service-url>`.\n4. Review NetworkPolicy resources that might block inter-service traffic.',
      severity: 'critical',
      confidence: 0.75,
    },
  },
  {
    test: /timeout|deadline exceeded|context deadline/i,
    result: {
      summary: 'Operations are timing out — a slow downstream dependency is causing cascading delays.',
      probable_cause:
        'Requests to a database, external API, or internal service are taking longer than the configured timeout. This can indicate a slow query, a resource bottleneck, or network congestion.',
      recommended_action:
        '1. Check database slow query logs for queries exceeding 1s.\n2. Review CPU and memory metrics for the downstream service.\n3. Consider increasing timeout thresholds temporarily to prevent cascading failures.\n4. Add circuit breaker logic to prevent timeout propagation.',
      severity: 'warning',
      confidence: 0.70,
    },
  },
];

const DEFAULT_RESULT = {
  summary: 'Deployment failed — root cause could not be automatically determined.',
  probable_cause:
    'No known error pattern was matched in the available logs. Manual investigation is required.',
  recommended_action:
    '1. Review the full deployment logs.\n2. Check Kubernetes events: `kubectl describe pod <pod>`.\n3. Compare this deployment with the last successful one to identify changed configurations or dependencies.',
  severity: 'warning',
  confidence: 0.30,
};

/**
 * @param {object} params
 * @param {object} params.deployment
 * @param {Array}  params.logs
 * @param {Array}  params.metrics
 * @returns {object} Structured analysis result
 */
export function heuristicAnalysis({ deployment, logs }) {
  const combinedText = logs.map((l) => l.message).join('\n');

  for (const pattern of PATTERNS) {
    if (pattern.test.test(combinedText)) {
      return {
        ...pattern.result,
        affected_components: [deployment.service_name],
        prevention: 'Implement automated canary deployments and rollback triggers based on error rate thresholds.',
      };
    }
  }

  return {
    ...DEFAULT_RESULT,
    affected_components: [deployment.service_name],
    prevention: 'Set up proactive alerting rules to catch anomalies before they cause deployment failures.',
  };
}
