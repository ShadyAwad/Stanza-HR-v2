<img src="public/icons/stanza-192.png" width="64" alt="Stanza fingerprint">

# Stanza HR

**Workforce management in English and Arabic · Built by [Shady Awad](https://github.com/ShadyAwad)**

[Try the live demo](https://stanza-hr.duckdns.org) · [Portfolio](https://shadyawad.github.io/portfolio/) · [2.2.0 · December 11, 2026](CHANGELOG.md) · [Release CI](https://github.com/ShadyAwad/Stanza-HR-v2/actions/runs/48762432813)

s’s working today, what changed, and what needs my approval?

Workspace Composer lets each person put those answers in one place. A manager can keep the weekly roster beside pending requests. An employee can clock in from the same workspace they use to check their next shift. The embedded controls use the same APIs and permission checks as the full modules.

![Full Demo workspace showing attendance, workforce totals, approvals, hiring and the weekly roster](docs/images/composer-2.2.0.png)

*Full Demo with synthetic records. Background pattern by [Steve Schoger, Hero Patterns](https://heropatterns.com/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).*

## A short tour

Choose a shortcut on the [sign-in page](https://stanza-hr.duckdns.org). All four use shared accounts with fictional records. Please keep personal information out of the demo.

| Sign in as | What to try |
| --- | --- |
| Full Demo | Compare workforce totals with leave and expense approvals. Explore the hiring pipeline. This account has no platform or operator privileges. |
| HR / Hiring | Follow an applicant through the pipeline, then inspect the organisation and team structure. |
| Manager Demo | Check team requests, the weekly roster and goals. |
| Employee Demo | Look up your schedule, attendance, goals and assigned equipment. |

Press **Ctrl+K** to find a module in English or Arabic. Try switching from Full Demo to Employee Demo and compare which reports you can run. First-use workspaces follow the role. A saved layout or direct module link takes precedence.

Other workflows include geofenced attendance, scheduled breaks, shift swaps, payroll and compensation, expenses, performance reviews, grievances, IT support, resignations, the company feed, private communications and audit history. Arabic layouts run right to left. **Help → Update history** keeps past release notes available after the invitation is dismissed.

## Inside Stanza

The React 19 client uses TypeScript, Vite and Tailwind CSS. A Node.js 22 modular monolith serves the built client and Express API. A second process handles background work.

```mermaid
flowchart LR
  Browser -->|HTTPS| Nginx
  Nginx -->|loopback| Web["Express + React assets"]
  Web --> DB[("PostgreSQL + PostGIS + pgvector")]
  Web -->|enqueue| Redis[("Redis")]
  Worker["BullMQ worker"] <-->|jobs and acknowledgements| Redis
  Worker --> DB
  Web -->|local CPU| Model["MiniLM via Transformers.js / ONNX Runtime"]
```

**Where access is decided.** A session identifies the caller. The server checks the operation and its scope, such as self, direct reports or company. It binds tenant context inside a database transaction and uses parameterized raw SQL for values. PostgreSQL row-level security (RLS) limits visible rows on protected tables. Composite foreign keys prevent cross-tenant links. A company-wide permission still ends at the company boundary.

**What runs later.** BullMQ handles work such as attendance rollups, audit tasks and communications dispatch. PostgreSQL holds business records. Redis coordinates jobs. Retries and completed-job retention have limits, but pending work can still accumulate if a worker falls behind.

[Architecture](docs/architecture.md) · [Request walkthrough](docs/architecture-walkthrough.md) · [Composer](docs/workspace-composer.md) · [Attendance](docs/attendance-policy.md) · [Communications](docs/communications.md) · [Grievances](docs/grievance-case-management.md) · [Appearance](docs/appearance-polish.md) · [Threat model](security-audit/threat-model.md)

## What happens when you type a command?

```mermaid
flowchart TD
  Q["English or Arabic query"] --> Rules{"Known command or rule?"}
  Rules -->|Yes| Check["Check operation, permissions and scope"]
  Rules -->|Eligible unresolved text| V["Embed locally and compare approved examples"]
  V --> Rank{"Clear winning intent?"}
  Rank -->|Yes| Check
  Rank -->|No| Stop["Offer choices or return no match"]
  Check -->|Allowed| Go["Open a module or run a supported report"]
  Check -->|Denied| Deny["Refuse the request"]
```

The semantic path embeds text into 384 dimensions. [pgvector retrieval](src/server/intelligent-router/store.ts) scores examples by cosine similarity (one minus cosine distance). The [default gates](src/server/intelligent-router/config.ts) require a score of 0.84 and a lead of 0.10 over the competing intent. These scores aren't probabilities. Unfamiliar phrasing, particularly in colloquial Arabic, can still yield no confident match.

Report totals come from deterministic queries. Missing evidence, incomplete data and denied access are distinct from a measured zero. Opening Leave doesn't mean a status filter was applied. The demo runs without generative inference, remote MCP or Qwen.

## Running on ARM64

The public demo runs on one Ubuntu Oracle Ampere A1 host with 2 OCPUs and 12 GiB RAM. Nginx terminates HTTPS. PostgreSQL, Redis and the app port stay private. Web and worker containers run as non-root with read-only roots, temporary scratch space, dropped capabilities and no privilege escalation. SSH identity was independently verified through OCI and administrative access remains restricted.

Secure HttpOnly cookies, origin checks and application rate limits remain in force. Nginx limits concurrent authentication, semantic and report work. Additional per-IP request rates are observation-only. Access logs are sanitized and rotated. Encrypted off-host backups complement storage monitoring. A shared network can still hit a login cooldown. Origin limits can't absorb a volumetric attack.

The portfolio blocks self-registration, shared-account passkey enrollment, protected identity and semantic administration changes, multipart uploads and offer PDF generation. Upload storage is read-only and external delivery is restricted. This is a synthetic demonstration, with no certification for handling real employee records.

### Measurements · December 11, 2026

Immediately before activation, a client on the ARM64 host sent HTTPS bursts through Nginx to `GET /api/clock-status`. Each client sent one request, cycling through four authenticated demo sessions.

| Concurrent clients | 1 | 5 | 10 | 25 |
| --- | ---: | ---: | ---: | ---: |
| Observed p95 (ms) | 106 | 121 | 154 | 331 |

All 41 reads returned HTTP 200. The harness selected sorted index `floor(0.95 × (n − 1))`. These tiny samples exclude sign-in, internet transit and browser rendering. They don't establish sustained capacity.

In a separate offline runtime check, loading the model took 1.68 s. One English embedding took 11.1 ms and one Arabic embedding took 7.7 ms. Neither timing includes vector lookup or report execution.

## Local development

For authorized local use, start with Node 22.12+, npm, PostgreSQL 15+ with PostGIS, pgvector, btree_gist and uuid-ossp available, and Redis. Use a dedicated development database. See [setup and test boundaries](docs/local-development.md) before provisioning fixtures.

```powershell
$env:ONNXRUNTIME_NODE_INSTALL_CUDA = 'skip'
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Configure the ignored environment and export the same local database URL for psql. On a **fresh database only**, run the first two lines below. Existing installations with the bootstrap schema start at migrations after backup.

```powershell
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f src/db/schema.sql
if ($LASTEXITCODE -ne 0) { throw "Bootstrap failed" }
npm run db:migrate
if ($LASTEXITCODE -ne 0) { throw "Migration failed" }
npm run dev
```

Open [localhost:3000](http://localhost:3000). The [guarded demo seed](docs/demo-seed.md) is optional. For offline semantic navigation, provision the pinned model separately using the paths and checksums in the [Dockerfile](Dockerfile). npm installs the runtime libraries, not the model weights.

### Verification

```sh
npm run lint
npm run build
node --import tsx scripts/demo-landing-test.ts
```

[Hosted CI](.github/workflows/ci.yml) passed on [the deployed revision](https://github.com/ShadyAwad/Stanza-HR-v2/commit/f891758692bea047f021824770345dec867bd6c8). Ubuntu ran the locked install, type checks, production build and deterministic suites. Windows ran the argument-handling regressions. Separate browser checks exercised all four shortcuts, Arabic and English release history, logout and employee report denial. See [CI scope](docs/ci.md) and [security tests](docs/security-testing.md).

## Open work

- Improve English and Arabic paraphrase coverage and evaluate typo tolerance without lowering confidence gates.
- Expand physical-device and accessibility checks. Address pending queue growth and upstream traffic protection before scaling beyond a single web replica.
- Reassess the time-limited dependency exceptions by **January 1, 2027**. Restricted exposure is a mitigation, not a patch. See [operations and recovery](docs/operations.md).

## Author and licensing

© 2026 [Shady Awad](https://shadyawad.github.io/portfolio/). All rights reserved in the original work owned by the author. This repository is shared for public inspection. See [LICENSE](LICENSE) for reuse restrictions and [third-party notices](THIRD_PARTY_NOTICES.md) for separately licensed material.
