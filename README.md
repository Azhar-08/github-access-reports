# GitHub Organization Access Report Service

A production-ready Node.js REST API that connects to GitHub and generates a structured report showing which users have access to which repositories within a given organization.

---

## Features

- **Parallel API fetching** — uses `p-limit` to fetch collaborators for all repos concurrently (configurable concurrency)
- **Automatic rate-limit handling** — Octokit throttling plugin waits and retries on GitHub rate limits
- **In-memory caching** — reports are cached (default 5 min) to avoid hammering the API on every request
- **Two report views** — user-centric (user → repos) and repo-centric (repo → users) in a single response
- **Optional API key auth** — protect the endpoint with a shared secret
- **Graceful error handling** — per-repo errors are collected and surfaced without failing the entire report

---

## Project Structure

```
src/
├── config/         # Environment variable validation & config
├── controllers/    # Express route handlers
├── middleware/     # Auth (API key) + error handler
├── services/
│   ├── githubClient.js   # Octokit factory (throttling + retry)
│   ├── githubService.js  # GitHub API calls (repos, collaborators, teams)
│   └── reportService.js  # Report assembly + cache management
└── utils/
    ├── cache.js    # Simple TTL in-memory cache
    └── logger.js   # Winston logger
tests/
└── report.test.js  # Integration tests (mocked GitHub API)
```

---

## Prerequisites

- Node.js >= 18
- A GitHub **Personal Access Token (PAT)**

### Required token scopes

| Scope | Why |
|---|---|
| `read:org` | List org repos, teams, and members |
| `read:user` | Read user profile data |
| `repo` | Read collaborators on private repos (use `public_repo` if only public repos) |

Create one at: https://github.com/settings/tokens

---

## How to Run

### 1. Clone & install

```bash
git clone https://github.com/YOUR_USERNAME/github-access-report.git
cd github-access-report
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
GITHUB_TOKEN=ghp_your_token_here
GITHUB_ORG=your-org-name

PORT=3000
CACHE_TTL_SECONDS=300
CONCURRENCY_LIMIT=10

# Optional: set to protect the endpoint
API_KEY=your_secret_key
```

### 3. Start the server

```bash
# Production
npm start

# Development (auto-reload)
npm run dev
```

---

## API Endpoints

### Health Check

```
GET /health
```

No auth required. Returns `{ "status": "ok" }`.

---

### Full Access Report

```
GET /api/report
```

Returns the complete access report with both user-centric and repo-centric views.

**Query parameters:**

| Param | Type | Default | Description |
|---|---|---|---|
| `refresh` | boolean | `false` | Set to `true` to bypass cache and fetch fresh data |

**Example:**

```bash
curl http://localhost:3000/api/report \
  -H "x-api-key: your_secret_key"
```

**Response:**

```json
{
  "success": true,
  "data": {
    "generated_at": "2024-03-15T10:30:00.000Z",
    "organization": "my-org",
    "duration_ms": 4200,
    "cached": false,
    "cache_ttl_remaining_seconds": 300,
    "summary": {
      "total_repositories": 42,
      "total_users": 87,
      "errors": 0
    },
    "users": [
      {
        "login": "alice",
        "id": 123456,
        "avatar_url": "https://avatars.githubusercontent.com/u/123456",
        "html_url": "https://github.com/alice",
        "repo_count": 5,
        "repositories": [
          {
            "name": "frontend",
            "full_name": "my-org/frontend",
            "visibility": "private",
            "role_name": "admin",
            "permissions": { "admin": true, "push": true, "pull": true }
          }
        ]
      }
    ],
    "repositories": [
      {
        "name": "frontend",
        "full_name": "my-org/frontend",
        "visibility": "private",
        "html_url": "https://github.com/my-org/frontend",
        "collaborator_count": 12,
        "collaborators": [
          {
            "login": "alice",
            "role_name": "admin",
            "permissions": { "admin": true, "push": true, "pull": true }
          }
        ]
      }
    ]
  }
}
```

---

### User Report

```
GET /api/report/users/:username
```

Returns all repositories a specific user has access to.

```bash
curl http://localhost:3000/api/report/users/alice \
  -H "x-api-key: your_secret_key"
```

---

### Repository Report

```
GET /api/report/repos/:repoName
```

Returns all collaborators for a specific repository.

```bash
curl http://localhost:3000/api/report/repos/frontend \
  -H "x-api-key: your_secret_key"
```

---

### Invalidate Cache

```
DELETE /api/report/cache
```

Forces the next `/api/report` call to fetch fresh data from GitHub.

```bash
curl -X DELETE http://localhost:3000/api/report/cache \
  -H "x-api-key: your_secret_key"
```

---

## Running Tests

```bash
npm test
```

Tests use a fully mocked GitHub API client — no real token or network access required.

---

## Design Decisions & Assumptions

### Parallelism
Collaborators are fetched for all repos simultaneously using `p-limit` with a configurable concurrency cap (default: 10). This makes the service ~10× faster than sequential fetching for large orgs. GitHub's REST API rate limit is 5,000 requests/hour for authenticated users; 100 repos × ~2 pages = ~200 requests, well within limits.

### Caching
Reports are cached in-memory for 5 minutes (configurable via `CACHE_TTL_SECONDS`). For multi-instance deployments, replace `src/utils/cache.js` with a Redis-backed cache — the interface is intentionally minimal (`get`, `set`, `invalidate`).

### Collaborator scope
The report uses GitHub's "all" affiliation — this includes direct collaborators AND team members. If a user has access only via a team, they appear because Octokit's `listCollaborators` with `affiliation=all` resolves team membership server-side.

### Error resilience
If a single repo's collaborator fetch fails (e.g. 403 for a protected repo), it's logged and collected in the `errors` array — the rest of the report still completes successfully.

### Authentication
Uses a PAT (Personal Access Token). For production, a GitHub App with installation tokens is more secure and has higher rate limits, but requires more setup. The `createGitHubClient` factory in `src/services/githubClient.js` can be swapped to use App auth without changing anything else.

### Scale
At 100 repos + 1000 users, a single report generation takes roughly 5–15 seconds depending on GitHub API latency. Caching ensures subsequent requests are instant. For orgs with 500+ repos, increase `CONCURRENCY_LIMIT` (up to ~20 before secondary rate limits kick in).
