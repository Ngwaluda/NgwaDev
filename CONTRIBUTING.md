# Contributing to Denison

Thank you for your interest in contributing. This document outlines the process for contributing code, documentation, and bug reports.

---

## Code of Conduct

Be respectful. Be constructive. We're all here to build something good.

---

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/your-username/denison.git`
3. Follow the [Local Development setup](docs/DEPLOYMENT.md#local-development)
4. Create a feature branch: `git checkout -b feat/your-feature-name`

---

## Branching Strategy

| Branch | Purpose |
|---|---|
| `main` | Production-ready code. Protected — requires PR + review. |
| `develop` | Integration branch. All feature branches target here. |
| `feat/*` | New features |
| `fix/*` | Bug fixes |
| `chore/*` | Maintenance (deps, CI, docs) |
| `hotfix/*` | Emergency production fixes |

---

## Commit Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(scope): <short summary>

[optional body]

[optional footer]
```

**Types**: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `ci`

**Examples**:
```
feat(agent): add Ollama fallback for local LLM inference
fix(backend): resolve refresh token rotation race condition
docs(arch): add ADR for Bull queue decision
chore(deps): upgrade socket.io to v4.7.5
```

---

## Pull Request Process

1. Ensure your branch is up to date with `develop`
2. All tests must pass: `npm test`
3. Lint must pass: `npm run lint`
4. Add tests for any new functionality
5. Update relevant documentation
6. Fill in the PR template completely
7. Request a review from at least one maintainer

### PR Title Format

```
feat(scope): Brief description of change
```

---

## Testing Requirements

- **Unit tests** for all service-layer functions
- **Integration tests** for all API routes (use supertest)
- **Minimum coverage**: 70% lines, 60% branches
- Tests live in `<service>/src/**/__tests__/` or `<service>/tests/`

```bash
# Run all tests with coverage
cd backend && npm test -- --coverage

# Run a specific test file
npm test -- auth.test.js

# Watch mode during development
npm run test:watch
```

---

## Code Style

- **JavaScript**: ESLint with the project config
- **Imports**: ES modules (`import/export`), not CommonJS
- **Error handling**: Always use the `createError()` utility, never `throw new Error()` in routes
- **Logging**: Use the shared `logger` (pino), never `console.log`
- **Async**: async/await everywhere; no raw Promise chains

---

## Reporting Bugs

Use the GitHub issue tracker. Include:
- Steps to reproduce
- Expected vs actual behavior
- Environment (OS, Node version, Docker version)
- Relevant logs

---

## Feature Requests

Open a GitHub Discussion before writing code for large features. This avoids wasted effort if the direction doesn't align with the roadmap.

---

## Documentation

Docs live in `/docs`. Update them as part of the PR that introduces the change. Don't leave docs as a follow-up.
