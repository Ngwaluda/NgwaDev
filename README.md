# 🧠 Denison

> **AI-Powered Observability & Deployment Platform** — Production-grade infrastructure intelligence for modern engineering teams.

[![CI/CD](https://img.shields.io/github/actions/workflow/status/your-org/denison/ci.yml?label=CI%2FCD&style=flat-square)](https://github.com/your-org/denison/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=flat-square&logo=docker)](docker-compose.yml)
[![AWS](https://img.shields.io/badge/AWS-EKS%20%7C%20Lambda%20%7C%20S3-FF9900?style=flat-square&logo=amazonaws)](infrastructure/)
[![Node](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js)](backend/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react)](frontend/)

---

## What is Denison?

Denison is an enterprise-grade **AI-assisted monitoring and deployment orchestration platform** designed to eliminate "log fatigue" and deployment blindness from engineering teams. It unifies your cloud metrics, deployment pipelines, and container health into a single real-time dashboard — and uses an AI agent to interpret failures in plain English.

**Built for senior engineers who are tired of context-switching between 6 different tools just to understand why prod is down.**

---

## ✨ Key Features

| Feature | Description |
|---|---|
| 🔴 **Live System Metrics** | Real-time WebSocket feed for CPU, memory, network, and pod health across all clusters |
| 🚀 **Deployment Pipeline View** | Visual CI/CD status with stage-by-stage breakdown, rollback triggers, and audit logs |
| 🤖 **AI Root Cause Analysis** | On-demand LLM analysis of logs to produce human-readable incident summaries |
| 🔔 **Smart Alerting** | Rule-based and anomaly-based alerting with multi-channel delivery (Slack, PagerDuty, email) |
| 🔐 **RBAC & Auth** | JWT + refresh token auth with role-based access: Admin, Engineer, Viewer |
| 📊 **Historical Analytics** | PostgreSQL-backed historical metrics with configurable retention and export |
| 📦 **Infrastructure as Code** | Full Terraform modules for AWS EKS, RDS, ElastiCache, and VPC |
| 🐳 **One-Command Local Dev** | Complete docker-compose environment for zero-friction onboarding |

---

## 🏗 Architecture Overview

```
┌──────────────────────────────────────────────────────────────────────┐
│                         DENISON PLATFORM                             │
│                                                                      │
│  ┌─────────────┐     ┌───────────────────┐     ┌─────────────────┐  │
│  │  React +    │────▶│  Node.js/Express  │────▶│  PostgreSQL     │  │
│  │  Next.js    │◀────│  GraphQL API      │◀────│  (metrics/logs) │  │
│  │  Dashboard  │     │  REST + WS        │     └─────────────────┘  │
│  └─────────────┘     └────────┬──────────┘     ┌─────────────────┐  │
│                               │                │  Redis Cache    │  │
│                               │                │  (real-time)    │  │
│                               │                └─────────────────┘  │
│                       ┌───────▼──────────┐                          │
│                       │   AI Agent       │                          │
│                       │  (Log Analyzer)  │                          │
│                       │  OpenAI / Local  │                          │
│                       └──────────────────┘                          │
│                                                                      │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │                     AWS INFRASTRUCTURE                       │    │
│  │  EKS Cluster │ Lambda Functions │ S3 Buckets │ CloudWatch   │    │
│  └─────────────────────────────────────────────────────────────┘    │
│                                                                      │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │              CI/CD (GitHub Actions)                          │    │
│  │  Build → Lint → Test → Docker Scan → Push → Deploy          │    │
│  └─────────────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────────────┘
```

See [ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed data-flow diagrams and ADRs.

---

## 📁 Repository Structure

```
denison/
├── frontend/           # Next.js 14 dashboard application
├── backend/            # Node.js/Express API server (REST + GraphQL + WebSocket)
├── agent/              # AI log analysis microservice
├── infrastructure/     # Terraform IaC + Helm charts
├── scripts/            # Developer utility scripts
├── .github/            # CI/CD workflows and PR templates
└── docs/               # Architecture docs, ADRs, runbooks
```

---

## 🚀 Quick Start (Local Dev)

### Prerequisites
- Docker & Docker Compose v2+
- Node.js 18+
- An OpenAI API key (or use the local LLM mode)

### One-command setup

```bash
# 1. Clone the repo
git clone https://github.com/your-org/denison.git && cd denison

# 2. Copy environment config
cp .env.example .env
# → Edit .env and add your OPENAI_API_KEY (or set AI_MODE=local)

# 3. Start the entire stack
docker-compose up --build

# 4. Open the dashboard
open http://localhost:3000
```

Default credentials: `admin@denison.local` / `denison-dev-2026`

---

## 🧪 Running Tests

```bash
# Backend unit + integration tests
cd backend && npm test

# Frontend component tests
cd frontend && npm test

# E2E tests (requires running stack)
npm run test:e2e
```

---

## ☁️ Deploying to AWS

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the full guide. TL;DR:

```bash
cd infrastructure/terraform/environments/prod
terraform init
terraform plan -out=tfplan
terraform apply tfplan
```

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). We follow [Conventional Commits](https://www.conventionalcommits.org/).

---

## 📄 License

MIT © 2026 Denison Contributors
