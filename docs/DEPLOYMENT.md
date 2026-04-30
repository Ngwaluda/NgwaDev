# Denison — Deployment Guide

## Overview

Denison supports three deployment targets:
- **Local Dev** — Docker Compose (zero cloud setup)
- **Staging** — AWS EKS via GitHub Actions on `develop` branch push
- **Production** — AWS EKS via GitHub Actions on `main` branch push with manual approval gate

---

## Local Development

### Prerequisites
| Tool | Minimum Version |
|---|---|
| Docker | 24.0+ |
| Docker Compose | v2.20+ |
| Node.js | 18.0+ |
| Git | 2.40+ |

### Steps

```bash
# Clone
git clone https://github.com/your-org/denison.git
cd denison

# Configure environment
cp .env.example .env
# Edit .env — at minimum set OPENAI_API_KEY or set AI_MODE=local

# Start all services
docker-compose up --build

# In a separate terminal — seed demo data
docker-compose exec backend npm run seed

# Access points:
# Dashboard:   http://localhost:3000
# API:         http://localhost:4000/api/v1/health
# GraphQL:     http://localhost:4000/graphql
# Grafana:     http://localhost:3001  (admin / denison_grafana)
# Prometheus:  http://localhost:9090
# MailHog:     http://localhost:8025
```

### Teardown

```bash
# Stop and remove containers
docker-compose down

# Also remove volumes (deletes all data)
docker-compose down -v
```

---

## AWS Setup (One-Time)

### 1. AWS Prerequisites

```bash
# Install required tools
brew install awscli terraform kubectl helm

# Configure AWS credentials
aws configure
# Enter: Access Key ID, Secret Access Key, Region (us-east-1), Output (json)
```

### 2. Bootstrap Terraform State Backend

```bash
# Create S3 bucket for Terraform state
aws s3 mb s3://denison-terraform-state --region us-east-1

# Enable versioning
aws s3api put-bucket-versioning \
  --bucket denison-terraform-state \
  --versioning-configuration Status=Enabled

# Create DynamoDB table for state locking
aws dynamodb create-table \
  --table-name denison-terraform-locks \
  --attribute-definitions AttributeName=LockID,AttributeType=S \
  --key-schema AttributeName=LockID,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST
```

### 3. GitHub Secrets

Add these secrets to your GitHub repository (Settings → Secrets → Actions):

| Secret | Description |
|---|---|
| `AWS_ACCESS_KEY_ID` | IAM user access key |
| `AWS_SECRET_ACCESS_KEY` | IAM user secret key |
| `AWS_ACCOUNT_ID` | Your 12-digit AWS account ID |
| `SLACK_WEBHOOK_URL` | Slack incoming webhook for notifications |
| `DENISON_WEBHOOK_URL` | Your deployed Denison URL for self-reporting |
| `DENISON_WEBHOOK_SECRET` | Matches `WEBHOOK_SECRET` in app config |

---

## Deploying to Staging

```bash
# Push to develop branch — GitHub Actions handles the rest
git push origin develop

# Monitor the pipeline
# → GitHub Actions tab in your repository

# Check deployment status
aws eks update-kubeconfig --name denison-staging --region us-east-1
kubectl get pods -n denison-staging
```

---

## Deploying to Production

Production deployments require a manual approval in GitHub Actions.

```bash
# Merge to main
git checkout main
git merge develop
git push origin main

# → Go to GitHub Actions
# → Find the "Deploy → Production" job
# → Click "Review deployments" → Approve
```

### Manual Helm Deploy (Emergency)

```bash
# Get cluster credentials
aws eks update-kubeconfig --name denison-prod --region us-east-1

# Deploy
helm upgrade --install denison ./infrastructure/helm/denison-app \
  --namespace denison-prod \
  --create-namespace \
  --set global.imageTag=<git-sha> \
  --set global.registry=<account-id>.dkr.ecr.us-east-1.amazonaws.com \
  --values ./infrastructure/helm/denison-app/values-prod.yaml \
  --wait --timeout 10m

# Check rollout
kubectl rollout status deployment/denison-backend -n denison-prod
```

---

## Rollback

### Helm Rollback (Recommended)

```bash
# List release history
helm history denison -n denison-prod

# Rollback to previous revision
helm rollback denison -n denison-prod

# Rollback to specific revision
helm rollback denison 3 -n denison-prod
```

### Kubernetes Rollback

```bash
kubectl rollout undo deployment/denison-backend -n denison-prod
kubectl rollout undo deployment/denison-agent -n denison-prod
```

---

## Health Checks

```bash
# API health
curl https://your-domain.com/api/v1/health

# All pods running
kubectl get pods -n denison-prod

# Recent events (useful for debugging)
kubectl get events -n denison-prod --sort-by='.lastTimestamp'

# Backend logs
kubectl logs -l app=denison-backend -n denison-prod --tail=100 -f

# Agent logs
kubectl logs -l app=denison-agent -n denison-prod --tail=50
```

---

## Environment Variables Reference

See [.env.example](./.env.example) for the full list with descriptions.

Critical production variables (set via AWS Secrets Manager):
- `DATABASE_URL` — RDS PostgreSQL connection string
- `REDIS_URL` — ElastiCache Redis connection string
- `JWT_SECRET` — 64-character random string
- `OPENAI_API_KEY` — Required unless `AI_MODE=local`
