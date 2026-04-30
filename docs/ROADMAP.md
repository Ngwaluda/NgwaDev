# Denison — Developer Roadmap & Build Workflow

## Phase 1 — Foundation (Week 1–2)

### Goals
Get the local development environment working end-to-end with real data flowing through all services.

### Tasks

**Infrastructure**
- [ ] Set up the monorepo structure (all folders, package.json files, Dockerfiles)
- [ ] Write `docker-compose.yml` with all services (postgres, redis, backend, agent, frontend)
- [ ] Write the database migration SQL and run it
- [ ] Seed demo services, users, and historical metrics

**Backend**
- [ ] Implement database connection module (`config/database.js`)
- [ ] Implement Redis connection module (`config/redis.js`)
- [ ] Build auth routes: login, refresh, logout
- [ ] Build JWT + RBAC middleware
- [ ] Implement services CRUD endpoints
- [ ] Implement metrics write path (bulk insert)
- [ ] Start the metrics collector cron job (mock data generation)

**Agent**
- [ ] Scaffold the agent Express server
- [ ] Implement the `buildAnalysisPrompt()` function
- [ ] Integrate OpenAI API with JSON response format
- [ ] Implement the heuristics fallback
- [ ] Wire up the `/analyze` endpoint

**Verification**
```bash
docker-compose up --build
curl http://localhost:4000/api/v1/health   # Should return { status: 'ok' }
curl http://localhost:5000/health          # Agent health
```

---

## Phase 2 — Real-time & Deployments (Week 3)

### Goals
Add WebSocket live metric streaming and the deployment event pipeline.

### Tasks

**Backend**
- [ ] Implement Socket.IO server with room-based subscriptions (`service:${id}`, `global`)
- [ ] Connect metrics collector to Socket.IO broadcast
- [ ] Build deployment webhook endpoint (receives GitHub Actions events)
- [ ] Build deployments history API with pagination
- [ ] Implement rollback endpoint (creates new deployment with `trigger_type=rollback`)
- [ ] Build log ingest and query endpoints with filtering

**Agent**
- [ ] Add Bull job queue consumer for analysis requests
- [ ] Add log fetching from PostgreSQL for the analysis window
- [ ] Emit Socket.IO event on analysis completion (via backend)

**Testing**
- [ ] Write integration tests for auth routes
- [ ] Write integration tests for deployments webhook
- [ ] Write unit tests for metrics collector

---

## Phase 3 — Frontend (Week 4)

### Goals
Build the Next.js dashboard and connect it to the live backend.

### Tasks

**Setup**
- [ ] Initialize Next.js 14 (App Router) with Tailwind CSS
- [ ] Set up Zustand store (auth state, active service, environment filter)
- [ ] Set up React Query for API data fetching
- [ ] Implement Socket.IO client hook (`useSocket`)
- [ ] Implement Axios instance with JWT injection and refresh-token interceptor

**Pages & Components**
- [ ] `/` — Overview dashboard (stats, service list, alerts)
- [ ] `/services` — Services list with health indicators
- [ ] `/services/[id]` — Service detail: metrics chart, log stream, deployment history
- [ ] `/deployments` — Deployment history table with pipeline visualization
- [ ] `/deployments/[id]` — Deployment detail with AI analysis panel
- [ ] `/alerts` — Active and historical alerts with rule management
- [ ] `/logs` — Log explorer with level/service/time filters
- [ ] `/settings` — User management, alert rules, notification channels
- [ ] Auth pages: `/login`

**Real-time**
- [ ] Wire `metrics:tick` event to live-update the metrics chart and service status dots
- [ ] Wire `deployment:update` to refresh the deployment status badge in real time
- [ ] Wire `alert:fired` to show a toast notification

---

## Phase 4 — Infrastructure & CI/CD (Week 5)

### Goals
Deploy to AWS and establish the full CI/CD pipeline.

### Tasks

**Terraform**
- [ ] Write VPC module (public/private subnets, NAT gateway)
- [ ] Write EKS cluster module with managed node groups
- [ ] Write RDS PostgreSQL module (Multi-AZ for prod)
- [ ] Write ElastiCache Redis module
- [ ] Write ECR repository resources with lifecycle policies
- [ ] Write S3 bucket for log archiving
- [ ] Apply to staging environment first

**Helm**
- [ ] Write Helm chart for all three services (backend, frontend, agent)
- [ ] Write `values-staging.yaml` and `values-prod.yaml` overrides
- [ ] Configure Kubernetes HPA (autoscaling) for backend and agent
- [ ] Configure liveness and readiness probes for all services

**CI/CD**
- [ ] Finalize GitHub Actions workflow (test → build → scan → push ECR → deploy)
- [ ] Set up GitHub environment protection rules (manual approval for prod)
- [ ] Configure Trivy scan failure thresholds (block on CRITICAL)
- [ ] Set up Slack notifications on deploy success/failure

---

## Phase 5 — Polish & Portfolio (Week 6)

### Goals
Make the project portfolio-ready and maximize its impact on hiring managers.

### Tasks

**Documentation**
- [ ] Complete README with architecture diagram and quick-start
- [ ] Complete ARCHITECTURE.md with all ADRs
- [ ] Write RUNBOOK.md for on-call procedures
- [ ] Write DEPLOYMENT.md with step-by-step AWS guide
- [ ] Write a blog-style `docs/WHY.md` explaining design decisions

**GitHub Presentation**
- [ ] Add GitHub repository topics: `observability`, `devops`, `ai`, `kubernetes`, `nodejs`, `react`, `terraform`
- [ ] Pin the repo and write a compelling description
- [ ] Record a 3-minute Loom demo video walking through the live dashboard
- [ ] Add the Loom link to the README
- [ ] Create a `LIVE_DEMO.md` with Gitpod or Railway one-click deploy link

**Code Quality**
- [ ] Achieve > 70% test coverage on the backend
- [ ] Ensure all Trivy scans pass on the Docker images
- [ ] Run `npm audit` and resolve all HIGH/CRITICAL vulnerabilities
- [ ] Add ESLint + Prettier config files

---

## Architecture Evolution (Future)

After the initial build, these enhancements would move Denison toward a genuinely production-scale platform:

- **Distributed tracing**: Integrate OpenTelemetry for request tracing across services
- **TimescaleDB**: Migrate the metrics table to TimescaleDB for continuous aggregates and better query performance at scale
- **Multi-cluster support**: Allow Denison to monitor multiple EKS clusters across regions
- **Webhook integrations**: Outbound integrations with Jira (auto-create tickets on P0), GitHub (auto-revert PR on failed deploy)
- **Custom dashboards**: Drag-and-drop dashboard builder where teams define their own metric panels
- **Cost analytics**: AWS Cost Explorer integration to show spend per service alongside performance metrics
