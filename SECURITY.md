# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| 1.x (latest) | ✅ |
| < 1.0 | ❌ |

## Reporting a Vulnerability

**Please do not open public GitHub issues for security vulnerabilities.**

Report security issues to: **security@denison.internal**

Include:
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Any suggested fixes

You will receive a response within 48 hours. We aim to patch critical vulnerabilities within 7 days.

## Security Measures

### Authentication
- JWT access tokens (15-minute expiry) with httpOnly refresh tokens (7-day)
- Refresh tokens are rotated on every use
- Bcrypt password hashing (cost factor 10)
- Rate limiting on auth endpoints (20 req / 15 min)

### Infrastructure
- All database and cache access is within a private VPC subnet
- TLS terminated at the ALB; no plaintext external traffic
- AWS Secrets Manager for all credentials — no secrets in code or environment files
- Docker images scanned by Trivy on every CI build — pipeline blocks on CRITICAL CVEs

### Application
- All API inputs validated with Zod schemas
- SQL injection prevented via parameterized queries (pg driver)
- CORS restricted to known origins
- Helmet.js security headers on all responses
- RBAC enforced on every protected route

### Audit
- All sensitive actions written to the `audit_log` table with user, IP, and timestamp
- Audit log is append-only (no DELETE permissions granted to app user)
