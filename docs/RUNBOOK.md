# Denison — On-Call Runbook

> For on-call engineers responding to Denison platform incidents.

---

## Incident Severity Levels

| Level | Definition | Response Time |
|---|---|---|
| P0 — Critical | Production down, data loss risk | Immediate (< 5 min) |
| P1 — High | Major feature unavailable, widespread impact | < 15 min |
| P2 — Medium | Degraded performance, partial impact | < 1 hour |
| P3 — Low | Minor issues, workarounds available | Next business day |

---

## First Response Checklist

When paged:
1. Acknowledge the alert in PagerDuty
2. Check Denison dashboard → Overview page for the affected service
3. Run `kubectl get pods -n denison-prod` to check pod health
4. Check the Denison AI Analysis panel for an automated RCA
5. Join the incident Slack channel: `#incidents`
6. Post initial status update within 5 minutes of acknowledgement

---

## Common Incident Playbooks

### CrashLoopBackOff

**Symptoms**: Pod restarting repeatedly. Alert fires: "CrashLoopBackOff detected".

```bash
# 1. Identify the pod
kubectl get pods -n denison-prod

# 2. Get logs from the last crash
kubectl logs <pod-name> -n denison-prod --previous

# 3. Get Kubernetes events
kubectl describe pod <pod-name> -n denison-prod

# 4. Common causes:
#    - Missing env var → check deployment spec
#    - DB connection failure → check RDS reachability
#    - Port conflict → check service port config

# 5. If a bad deployment caused this, rollback:
helm rollback denison -n denison-prod
```

---

### OOMKilled — Memory Limit Exceeded

**Symptoms**: Container killed, high memory metrics in Denison dashboard.

```bash
# 1. Confirm OOMKill
kubectl describe pod <pod-name> -n denison-prod | grep -A5 OOMKilled

# 2. Check current memory limits
kubectl get deployment <deployment-name> -n denison-prod -o yaml | grep -A4 resources

# 3. Temporary fix — increase memory limit via Helm
helm upgrade denison ./infrastructure/helm/denison-app \
  --reuse-values \
  --set backend.resources.limits.memory=1Gi \
  -n denison-prod

# 4. Root cause — check for memory leaks:
#    - Request Denison AI Analysis on the failed deployment
#    - Review heap usage trends in Grafana
```

---

### Database Connection Failures

**Symptoms**: 500 errors on all API endpoints, logs show ECONNREFUSED to postgres.

```bash
# 1. Check RDS status
aws rds describe-db-instances \
  --db-instance-identifier denison-prod \
  --query 'DBInstances[0].DBInstanceStatus'

# 2. Test connectivity from within the cluster
kubectl run -it --rm debug --image=postgres:15 --restart=Never -n denison-prod -- \
  psql postgresql://denison:<password>@<rds-endpoint>:5432/denison -c '\l'

# 3. Check connection pool exhaustion
# Look for: "remaining connection slots are reserved"
# Fix: restart backend to reset pool
kubectl rollout restart deployment/denison-backend -n denison-prod

# 4. Check RDS CloudWatch metrics for CPU/connections spike
aws cloudwatch get-metric-statistics \
  --namespace AWS/RDS \
  --metric-name DatabaseConnections \
  --dimensions Name=DBInstanceIdentifier,Value=denison-prod \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%SZ) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%SZ) \
  --period 300 \
  --statistics Average
```

---

### High Error Rate Alert

**Symptoms**: Denison alert fires — error rate > 2% for > 5 minutes.

```bash
# 1. Check which endpoints are failing
# → Denison Log Explorer → filter by level=error, last 30 min

# 2. Check if a recent deployment is the cause
# → Denison Deployments → sort by time, compare with alert start time

# 3. If deployment-related — rollback
helm rollback denison -n denison-prod

# 4. If not deployment-related — check downstream dependencies
kubectl exec -it <backend-pod> -n denison-prod -- \
  curl -s http://payment-service/health
```

---

### AI Agent Not Responding

**Symptoms**: Analysis requests hang, timeout errors in backend logs.

```bash
# 1. Check agent pod
kubectl get pods -l app=denison-agent -n denison-prod

# 2. Check agent health endpoint
kubectl exec -it <backend-pod> -n denison-prod -- \
  curl http://denison-agent:5000/health

# 3. Restart agent
kubectl rollout restart deployment/denison-agent -n denison-prod

# 4. If OpenAI API is down — switch to local/heuristic mode
kubectl set env deployment/denison-agent AI_MODE=local -n denison-prod
```

---

## Escalation Path

| Who | When | Contact |
|---|---|---|
| On-call engineer | First responder | PagerDuty |
| Platform team lead | P0/P1 not resolved in 30 min | Slack DM |
| Engineering manager | P0 production data risk | Phone |
| AWS Support | Infrastructure-level AWS issues | aws.amazon.com/support |

---

## Useful Commands Reference

```bash
# All pods status
kubectl get pods -n denison-prod

# Stream logs from all backend pods
kubectl logs -l app=denison-backend -n denison-prod -f --tail=100

# Port-forward backend to local for debugging
kubectl port-forward svc/denison-backend 4000:4000 -n denison-prod

# Check Helm release history
helm history denison -n denison-prod

# Scale a deployment manually
kubectl scale deployment/denison-backend --replicas=5 -n denison-prod

# Get all secrets (base64 encoded)
kubectl get secret denison-secrets -n denison-prod -o yaml

# Check HPA (autoscaling) status
kubectl get hpa -n denison-prod
```

---

## Post-Incident

Every P0/P1 incident requires a post-mortem within 48 hours.

Template: [docs/POSTMORTEM_TEMPLATE.md](POSTMORTEM_TEMPLATE.md)

The post-mortem should cover:
- Timeline of events
- Root cause (use Denison AI analysis as a starting point)
- Impact scope
- What worked well in the response
- Action items to prevent recurrence
