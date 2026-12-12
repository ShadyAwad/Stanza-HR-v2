# Developer reference

## Local setup

These instructions are for authorized development. Review the [project license](../LICENSE) and [third-party notices](../THIRD_PARTY_NOTICES.md) before distributing a build. For maps, verify the rendered provider credits in both Locations and Signup on desktop and mobile. A working map or successful tile request does not verify attribution.

Use Node.js 22.12 or newer, npm, PostgreSQL 15 or newer with PostGIS, pgvector, btree_gist and uuid-ossp available, and Redis. Create an isolated local database, then:

```powershell
$env:ONNXRUNTIME_NODE_INSTALL_CUDA = 'skip'
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Configure DATABASE_URL privately in .env and export it in the shell for psql. Use a dedicated schema owner for setup and a restricted runtime role for the app. Set APP_BASE_URL and WebAuthn origin/RP ID for the browser origin; leave VITE_API_BASE_URL empty for same-origin requests. Redis defaults to 127.0.0.1:6379; REDIS_URL overrides host/port. Email and extraction adapters are optional. Secrets belong only in the ignored environment, never in VITE_ variables.

For a fresh database, apply the bootstrap schema, then the migrations. Existing databases need only the migration command. Stop the application and back up existing databases first:

```powershell
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f src/db/schema.sql
if ($LASTEXITCODE -ne 0) { throw "Bootstrap failed" }
npm run db:migrate
```

The runner sorts dated filenames and resolves the same-day shift-swap dependency explicitly; plain alphabetical order is insufficient. Migration history remains separate and additive. It stops on the first error and rolls back that file's transaction.

Back up existing databases before deployment migrations. The application does not run migrations automatically. Restart server and worker together after schema changes. The bootstrap currently omits some domain tables, so fresh installs also require `npm run db:migrate`. Test migrations only on disposable databases; do not reset a development database merely to simulate installation.

## Running the application

| Command | Behavior |
| --- | --- |
| npm run dev | Express APIs + Vite middleware/HMR and the BullMQ worker; default localhost:3000 |
| npm run dev:server | Express/Vite only, using Node watch with the tsx loader; asynchronous processing needs a worker |
| npm run dev:worker | Worker only, using the same watcher/loader; configured PostgreSQL and Redis required |
| npm run build | Bundles browser assets and dist/server.cjs, dist/worker.cjs and dist/migrate.cjs |
| npm start | Runs the built full-stack server with production configuration |
| npm run preview:full | Builds, then starts the full-stack production preview |
| npm run preview:frontend | Vite static preview, default localhost:4173; no backend or worker |
| npm run preview | Compatibility alias for preview:frontend |
| npm run clean | Removes only generated dist and legacy server.js |

Production preview serves frontend and APIs on one origin. Run the worker separately with `npm run start:worker`. For an alternate local port, set PORT, APP_BASE_URL and WEBAUTHN_ORIGIN to the same port; keep localhost as RP ID. Do not mix a frontend-only preview with API/session verification.

## Tests

`npm run lint` checks TypeScript and `npm run build` verifies production bundles. CI runs infrastructure-free logic, source-contract and lifecycle tests; [CI documentation](ci.md) explains the boundary. Domain scripts are listed in package.json. `npm run test:migrations` creates and removes a uniquely named temporary database and verifies bootstrap, replay and demo integrity; it requires CREATE DATABASE permission. `npm run test:integration` adds isolated database/Redis/HTTP suites and fresh production servers, requires a completed build, and uses no existing demo accounts. `npm run test:smoke:isolated` runs the same temporary-database setup with backend smoke and reliability checks only. Both require the test mutation guard and an explicit allowlist for the administrative connection.

Database/HTTP/Redis integration suites require disposable fixtures, a running configured server when specified, NODE_ENV=test, ALLOW_TEST_DATA_MUTATION=true and an explicit TEST_DATABASE_ALLOWLIST. HTTP targets must also pass the local/allowlist guard. Never use production credentials or run mutation suites on production. [Security testing](security-testing.md) covers session and tenant checks.

Attendance, Communications and grievance suites create disposable tenants and use real database/queue behavior with fake email providers. Fixture cleanup runs on failure. The demo integrity suite intentionally reconciles the known demo tenant and probes reset in a rolled-back transaction; use its separate demo guard configuration.

See [guarded fixture setup](demo-seed.md) and [operations](operations.md). The main Dashboard controller and server bootstrap remain large. Legacy startup DDL needs review when changing database grants. Keep confidential notes, drafts and uploads behind authorized reads.

### Measured native baseline and limitations

On December 6, 2026, a bounded loopback test on the native ARM64 host reused one synthetic employee session and issued six `GET /api/auth/session` requests per simulated client, using 1, 5, 10 and 25 concurrent clients with pauses between steps. The recorded p50/p95 values were:

| Concurrent clients | Requests | p50 | p95 | HTTP errors |
| --- | --- | --- | --- | --- |
| 1 | 6 | 29 ms | 47 ms | 0 |
| 5 | 30 | 38 ms | 82 ms | 0 |
| 10 | 60 | 84 ms | 112 ms | 0 |
| 25 | 150 | 171 ms | 205 ms | 0 |

This short session-status microbenchmark excludes browser rendering, internet latency, sustained mixed workloads and concurrent inference. It is not evidence of 25-user production capacity. One cold English semantic request took about 2.10 s, including about 2.00 s embedding time, and safely returned no match; an Arabic rule-resolved request took about 40 ms and does not measure warm vector inference. The sampled web/worker memory peaks were about 565/21 MiB. These are baseline measurements from the previous deployment. The December 11 release check exercised a different endpoint.
