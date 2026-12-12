# Production operations

## Runtime and deployment

Run one long-lived Node web/API instance and a separate BullMQ worker. PostgreSQL/PostGIS is the business-data authority; Redis is queue infrastructure. Place both services on a private network with managed PostgreSQL and Redis, or operate equivalent backed-up services. Cloudflare can provide DNS, HTTPS and a front door/tunnel to the web runtime. Cloudflare Workers are not the execution target for this persistent Express/BullMQ application.

Authentication rate limits remain process-local and reset on restart. Expired entries are pruned and the failed-login map has a fail-closed capacity bound. Keep WEB_REPLICAS=1, including during rolling deployment; use a stop/start or traffic-drained deployment. Multiple replicas require shared security limiters before rollout. Redis must support BullMQ commands, persistent connections, noeviction and appropriate persistence; do not use a REST-only Redis endpoint.

## Configuration and rollout

Supply configuration through the platform secret manager, never the image. Production startup validates database/Redis configuration, canonical origin, passkey origin/RP ID, QR encryption key, proxy hops and absolute durable upload paths. Email is optional: either omit both RESEND_API_KEY and EMAIL_FROM or configure both. Without email, delivery operations remain unavailable; do not treat them as successful. Sessions use random opaque tokens whose hashes are stored in PostgreSQL; there is no JWT signing secret.

Use DATABASE_SSL=true with validated certificates for hosted PostgreSQL; DATABASE_SSL_CA may contain a private CA. Use DATABASE_SSL=false and DATABASE_ALLOW_PLAINTEXT=true only inside an isolated private network. Pool defaults are 10 connections per process, 3-second acquisition, 30-second idle expiry and 15-second statement timeout. Include web, worker and migration pools in the database connection budget. Legacy auth/catalog foundation code still performs runtime DDL. Verify a restricted runtime database role before handling real records; move remaining bootstrap DDL into the migration job rather than granting the application superuser privileges.

Build once with npm ci and npm run build. The same image contains web, worker and migration entrypoints. A new database first needs src/db/schema.sql applied with psql ON_ERROR_STOP; then run node dist/migrate.cjs as one separately authorized migration job. Existing databases need only the migration job. It holds a PostgreSQL advisory lock; no web replica automatically migrates. Remove SSL URL query overrides when using DATABASE_SSL so the explicit certificate-validation policy remains authoritative. Roll out services only after the migration job succeeds. Migration history remains dated and replayable; back up before changing schema. Roll back an application image only while its schema contracts remain compatible.

Start web with npm start (or node dist/server.cjs under NODE_ENV=production); start worker with npm run start:worker (or node dist/worker.cjs). The runtime image runs as a non-root user. Override its web healthcheck for a worker-only container; monitor worker startup and job completion/failure logs instead of probing a nonexistent HTTP port. Set the supervisor termination grace period above 15 seconds. Each process drains once on SIGTERM/SIGINT; workers pause acquisition, allow active jobs up to eight seconds and force-close Redis sockets before the 15-second process deadline; fatal exceptions/rejections drain and exit nonzero. The supervisor must restart failures.

## HTTPS and proxy boundary

APP_BASE_URL and WEBAUTHN_ORIGIN must identify the public HTTPS origin; WEBAUTHN_RP_ID must match its host or parent domain. Plain HTTP is accepted only for localhost smoke/preview work. Set TRUST_PROXY_HOPS to the exact path length (0 for direct access). Prevent direct public access to the origin whenever hops are trusted, and ensure the ingress overwrites forwarding headers. Variable-length proxy paths need an address-based trust policy before deployment. Never accept client-supplied forwarding headers as an alternative topology.

Cookies are HttpOnly, SameSite=Lax and Secure for public hosts. Localhost remains usable without HTTPS. Same-origin mutation checks and revocation remain required. The worker removes expired/revoked sessions older than 30 days in bounded tenant batches every hour; retain audit history separately.

## Health and logs

/api/system/live checks process liveness. /api/system/ready checks PostgreSQL, critical table presence and Redis; it returns 503 during dependency failure or drain without infrastructure details. This table check is a minimal schema guard, not proof that every migration column is current. The legacy /api/system/health remains compatible; it is not a production readiness probe. Development health may include queue diagnostics; production does not expose them.

Every request receives a generated X-Request-ID; upstream values are ignored. JSON request logs include method, matched route template, status and duration, never URL query/body or identity data. Error logs include operation, bounded error code and request correlation ID. Keep logs access-controlled and use bounded retention. Alert on sustained readiness failure, pending background.hr outbox rows, failed BullMQ jobs, communications failed/reconciliation-required states and absent worker completion activity.

## Queue failure and recovery

HR dispatch persists background.hr outbox rows before Redis enqueue. Redis failure leaves durable pending work; the worker periodically re-enqueues pending rows. Attendance rollups are source-derived/idempotent, QR expiry is also enforced at token validation, and audit dispatch records are locked/marked transactionally to avoid duplicate audit inserts on retry. Terminal failures require operator review/retry; successful work marks its outbox record processed. Keep Redis persistence enabled, and investigate queue loss rather than treating Redis as authoritative.

Communications uses persisted message states and deterministic job IDs. Required enqueue failures return a failed/deferred outcome instead of claiming delivery. A sending message whose provider outcome is uncertain requires reconciliation before resending; do not replay such messages automatically. Notifications in other outbox event types are not consumed by the HR recovery dispatcher. No external email is needed for operations tests.

## Private files and R2

The public 2.2.0 demo denies multipart, upload and offer PDF routes and mounts upload storage read-only. For separately authorized upload-enabled deployments, mount durable writable storage at all four configured upload directories. Back up profile images, feed images, asset evidence and grievance attachments. Private APIs authorize tenant/domain access before reading and use private/no-store responses. Grievance keys are randomized, traversal-checked, and MIME/size validation remains server-side. Public avatar behavior is intentional and unchanged.

The grievance storage contract accepts private local storage or an injected object transport. R2 is a suitable future transport through its authenticated S3-compatible API (region auto). Keep r2.dev and public custom-domain access disabled, scope server-only credentials to the bucket, and use a separate prefix/bucket per environment. R2 credentials and an S3 transport are not configured or remotely verified here; the shipped backend remains durable filesystem storage. Existing keys must be migrated deliberately before swapping a backend. Do not expose signed/object URLs without repeating authorization. Object deletion must follow database lifecycle policy; do not expire grievance attachments merely because they are old.

## Backups and restoration

Adopt a declared RPO/RTO before handling real records. A starting policy is daily encrypted PostgreSQL backups retained 30 days, weekly backups retained 12 weeks, and provider PITR/WAL archiving where available. Back up durable file volumes on the same schedule with versioning or immutable retention. Keep copies in a separate account/location with restricted access. Redis AOF/persistence improves queue recovery but does not replace database backups.

Quarterly, restore PostgreSQL and matching file snapshots into an isolated environment, verify migration compatibility, login, tenant boundaries, private attachment retrieval and finance/attendance integrity. Disable email and outbound delivery during restore exercises. Record operator restore evidence outside this source repository. Reconcile pending jobs and uncertain communications outcomes before enabling the worker on a restored production environment. Do not invent successful backup/restore evidence.

## CI and verification

CI runs clean installation, types, production builds and deterministic tests. Operations unit tests run without external services. For local full deployment checks, configure the existing database mutation allowlist plus a dedicated localhost WORKER_SMOKE_REDIS_URL and run npm run test:deployment. It creates/drops only a generated temporary database, checks migration replay, built processes, readiness failure, cookie/proxy behavior and private artifact protection. npm run test:integration verifies domain controls separately. Build the Docker image, then run npm run test:containers for non-root production startup, Redis stop/restart and real Linux SIGTERM draining. Its generated containers are removed afterward. A Windows process kill alone is not evidence of graceful signal handling.

Hashed /assets files cache immutably; HTML revalidates. API responses default to private/no-store. Backend .cjs bundles, SQL and source maps are not served. Upload/body/page limits remain bounded; heavy rendering bundles still need optimization. No deployment secrets or automatic CD are configured.

## Time-limited portfolio dependency exception: SEC-2026-12-02-TAR

The repository owner authorized this restricted release-candidate exception on December 2, 2026 and its extension to all 19 listed advisories on December 4, 2026 after the CPU-only extraction/listing-path review. That exception alone did not authorize publication. Separate owner approval covered the December 11 synthetic demo launch without changing the review deadline. Review no later than **January 1, 2027**, or immediately if any condition below changes. Re-run both npm audits at review; do not suppress, dismiss, or describe these findings as fixed.

The production dependency chain is `@huggingface/transformers@3.8.1 -> onnxruntime-node@1.21.0 -> tar@7.5.24`. ONNX declares tar as a required dependency, so it remains in the runtime installation even with `npm ci --omit=dev`. No dependencies are manually deleted, and no incompatible tar 8 override is used. The compatible tar 7.5.24 patch fixes [GHSA-ph3c-p786-j4rp](https://github.com/advisories/GHSA-ph3c-p786-j4rp); **19 advisories remain, with package-level severity high**, as assessed December 4, 2026. This is mitigation and temporary risk acceptance, not complete remediation.

All of these conditions are mandatory:

- CPU-only Linux portfolio deployment using the pinned MiniLM assets and existing ONNX/Transformers versions.
- `ONNXRUNTIME_NODE_INSTALL_CUDA=skip` throughout dependency installation and runtime. Both Docker dependency-install stages already set it. Do not run the CUDA installer.
- No endpoint or background job may process untrusted archives through tar. Introducing archive processing invalidates this exception.
- Experimental MCP launchers are not production entrypoints and are not exposed remotely; Qwen is not a production dependency or process. Keep `STANZA_ROUTER_AI_MODE=disabled`.
- Run the application and worker as the existing non-root image user.
- Synthetic demo data only; no real employee or business records.

Reachability assessment: the pinned ONNX package uses tar in `script/install.js` for optional CUDA archive processing. With the skip flag, it exits before parser/archive operations. Its CPU inference entrypoint does not invoke that installer. The installer uses `tar.t()` for streaming archive listing/parsing and copies selected entries; it does not use `tar.x()`. The skip guard precedes this path. Source inspection found no Stanza archive extraction or listing endpoint, background job or recovery command using node-tar. Importing the tar module alone does not parse an archive. This reduces the observed exposure under these conditions; the vulnerable library is still present and this does not establish universal non-exploitability.

Validation: the installer compatibility regression runs the real ONNX installer source with the installed tar against a benign synthetic archive and an in-memory HTTPS substitute; it downloads no GPU assets. It checks the Node-stream API, allowed output files and their contents. Packaging tests verify the CUDA skip path and non-root configuration. Linux inference is tested with networking disabled and read-only pinned model assets. No final immutable image or native Oracle ARM64 performance claim is implied by these checks.

Remaining advisory inventory:

- [GHSA-25mm-r35j-6hgm](https://github.com/advisories/GHSA-25mm-r35j-6hgm): node-tar UnpackSync never completes sync-stream extraction after any failing entry (PEND/UNPEND imbalance).
- [GHSA-mhqm-9wj8-w7r4](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4): node-tar: Symlink containment bypass via nested symlink + '..' (lexical linkpath check).
- [GHSA-jmj2-9c5q-vw73](https://github.com/advisories/GHSA-jmj2-9c5q-vw73): node-tar: Symlink linkpath containment bypass via entry paths ending in '/.'.
- [GHSA-hqgx-p3r3-2cfg](https://github.com/advisories/GHSA-hqgx-p3r3-2cfg): node-tar: SymbolicLink extraction escapes the extraction directory on non-Windows hosts via a backslash separator differential.
- [GHSA-gvrf-jx37-rjv5](https://github.com/advisories/GHSA-gvrf-jx37-rjv5): node-tar: Symlink linkpath escape check is lexical: '..' after an in-archive symlink creates symlinks outside the extraction directory.
- [GHSA-6wwr-g865-f46r](https://github.com/advisories/GHSA-6wwr-g865-f46r): node-tar: Nested symlink target can escape node-tar extraction root.
- [GHSA-4pf9-5fpx-xmr6](https://github.com/advisories/GHSA-4pf9-5fpx-xmr6): node-tar: Symlink target escapes the extraction directory through an in-archive symlink chain.
- [GHSA-3wwj-8j6r-q339](https://github.com/advisories/GHSA-3wwj-8j6r-q339): node-tar: Symlink containment bypass via chained symlinks lets tar.x() create links that resolve outside the extraction directory (regression since 7.5.5).
- [GHSA-98v3-7xjr-fg83](https://github.com/advisories/GHSA-98v3-7xjr-fg83): node-tar async extraction deadlocks permanently when an entry's linkpath is a hierarchical relative of its own path.
- [GHSA-wpwg-r92p-fjjh](https://github.com/advisories/GHSA-wpwg-r92p-fjjh): node-tar: Incomplete NUL-byte truncation in ustar, GNU, and PAX names causes name differentials and async crashes.
- [GHSA-rgjp-p5j7-w36x](https://github.com/advisories/GHSA-rgjp-p5j7-w36x): node-tar parses PAX extended headers by newline-splitting instead of length-delimiting, causing record dropping and forged-field injection.
- [GHSA-qv2w-fc3h-pm27](https://github.com/advisories/GHSA-qv2w-fc3h-pm27): node-tar: Archive framing differential from PAX size still being applied to GNU/PAX meta entries via ReadEntry and related size/precedence inconsistencies.
- [GHSA-p96f-8xj2-g85p](https://github.com/advisories/GHSA-p96f-8xj2-g85p): node-tar: ReadEntry pending PAX size reapplication permits metadata-body file smuggling.
- [GHSA-mpg7-vg3p-wc3m](https://github.com/advisories/GHSA-mpg7-vg3p-wc3m): node-tar: Newline injection in PAX extended-header records enables entry-attribute forgery (path overwrite → npm postinstall RCE on Windows).
- [GHSA-ffhw-4r4q-5cwv](https://github.com/advisories/GHSA-ffhw-4r4q-5cwv): node-tar: Global PAX extended header injects attacker-controlled linkpath into tar.Parser entries, bypassing strict-mode validation.
- [GHSA-7c32-79xj-j3jp](https://github.com/advisories/GHSA-7c32-79xj-j3jp): node-tar: A small archive exhausts memory or CPU through path-reservation bookkeeping.
- [GHSA-72fp-85cc-g945](https://github.com/advisories/GHSA-72fp-85cc-g945): node-tar crashes the process with an uncaught exception on a 4-byte zstd magic header when the Node runtime lacks native zstd.

Remediation plan: track a supported patch/backport or compatible upstream ONNX release that removes or fixes the installer dependency. Evaluate it separately with the installer, production installation, offline inference and authorization regressions before changing the native stack. A tar 8 override is not approved: its stream API changes are incompatible with the pinned installer. At the deadline, explicitly renew this exception based on fresh evidence or withhold deployment; do not let it renew automatically. The exception owner is the repository owner/release approver.

### Audit inventory refresh — December 4, 2026

Both full and production-only npm audits now enumerate **19 tar advisories**, still one high-severity vulnerable package. The extension includes these two entries that were absent from the original 17-item inventory:

- [GHSA-xm6h-2993-3ch9](https://github.com/advisories/GHSA-xm6h-2993-3ch9) / CVE-2026-140230: symlink-target path reservations can amplify memory use quadratically during extraction.
- [GHSA-9hmx-4f52-v64x](https://github.com/advisories/GHSA-9hmx-4f52-v64x) / CVE-2026-140231: decompression buffering and queued zero-size entries can exhaust memory without exceeding the decompression-ratio limit.

The reviewed installed copy remains tar 7.5.24 through the pinned ONNX installer. The same archive-processing prerequisites and CPU/CUDA-skip restrictions apply; no Stanza archive-processing endpoint was found. Both are mitigated by disabling the archive-processing path, not fixed. The owner conditionally authorized the expanded exception after confirming those restrictions; this review found no reachable Stanza extraction or listing path. The original January 1, 2027 deadline is unchanged. Do not use tar 8 or upgrade ONNX/Transformers without a separately qualified compatibility change.

## Maintenance image permissions and npm hygiene

The maintenance target defaults to `node` (UID/GID 1000), as does the web/worker target. OS root is not required for migrations, runtime-role grants, synthetic provisioning or demo recovery. PostgreSQL privileges still come from the explicit migration connection; OS UID does not grant database privileges. Never put that connection in the web/worker environment.

Run maintenance as a one-shot process with an explicit secure environment file, a read-only root filesystem, a writable `/tmp`, dropped capabilities and `no-new-privileges`. For recovery, mount the four configured data directories at `/data/profile-images`, `/data/company-feed`, `/data/assets` and `/data/private-grievances`. Provision their ownership for UID/GID 1000 on the host; mounting a root-owned volume hides the image's prepared ownership. The maintenance-only `DEMO_RECOVERY_DIRECTORY` defaults to `/data/demo-recovery`; mount a fifth protected persistent checkpoint directory there, owned by UID/GID 1000 with mode 0700. Checkpoints and case-history backups must survive between initialize and recover commands. Do not make `/app` or the pinned model writable to work around a permissions error.

Example (substitute an approved image reference and operator-owned environment file):

```sh
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  --tmpfs /tmp:rw,nosuid,size=256m \
  --env-file /secure/stanza-maintenance.env \
  stanza-maintenance:APPROVED_REVISION --import tsx scripts/migrate.ts
```

The maintenance environment must explicitly set the four data-directory variables when a command needs files. Mount the corresponding directories read/write for seed/recovery operations that require them. Database bootstrap/extensions and external `psql`/backup tools remain controlled operator prerequisites; they are not provided by granting the Node container OS root.

Both dependency-install stages set `NPM_CONFIG_LOGS_MAX=0` and clean npm's download cache in the same install layer. This prevents npm debug files from being created without hiding console errors or audit results. Keep deployment logs outside images and avoid credentials in command arguments.

## Pinned Debian security backports

`deployment/debian-security-packages.json` records the reviewed Bookworm-security versions, architectures, archive sizes and SHA-256 values for libzstd1, the four installed PAM packages and zlib1g. Both fresh Node base stages invoke the build-only installer. APT validates signed repository metadata; the installer additionally verifies every downloaded archive against the reviewed hashes before installation and rejects unrelated package changes. It then cleans package archives and index lists. Do not replace this with an unrestricted distribution upgrade or mix packages from another Debian release.

These backports address DLA-4941-1, DLA-4946-1 and DLA-4951-1 and their five named CVEs. They do not resolve every advisory in those source packages. They also do not patch statically bundled libraries in Node or libvips: the frozen Node binary reports Zstd 1.5.7 and zlib 1.3.1-e00f703. A version string alone does not establish whether a vendor backport is present. Stanza has no identified Zstd API caller or Zstd HTTP decoding endpoint; retain the vendor-copy review gap rather than claiming all compression libraries are patched.

The original images remain unchanged until separately approved replacements are built and inspected. Qualification in disposable AMD64 and emulated ARM64 containers is not native Oracle validation, a clean OS vulnerability scan, or acceptance of unresolved OS advisories. Native-host capability/mount checks and the remaining advisory review or explicit risk decisions are deployment prerequisites.

## Restricted portfolio OS advisory disposition

The remaining OS advisory review identified no additional immediate package upgrade for the qualified restricted profile beyond the six pinned backports. This is a scoped release assessment, not a claim that every installed component is unaffected. Preserve the per-advisory residual review evidence and reassess when inputs, native libraries or operator workflows change.

Both web and worker must run non-root with a read-only root filesystem, `--cap-drop ALL` and `--security-opt no-new-privileges`, explicit writable data mounts, private PostgreSQL/Redis, and synthetic records only. Maintain the existing request/file/pixel limits. No visitor shell, arbitrary native-model loading, untrusted archive extraction/listing, remote MCP, generative fallback or Linux locale/environment configuration is exposed. These restrictions are required for the local-privilege and operator-only advisory disposition; image `USER node` alone is insufficient. The December 11 ARM64 deployment verified non-root execution, read-only roots, dropped capabilities and no-new-privileges for both services.

The pinned native image parser rejected benign SVG declarations selecting ISO-2022-CN-EXT, CP949, EUC-JISX0213 and SHIFT_JISX0213 in the focused review. This is evidence about those encoding paths, not a universal exclusion of every libc or native-code flaw. Debian backports do not establish the patch state of separately bundled vendor code. Keep those distinctions in fresh image scan results.


## 2.2.0 traffic protection and requalification

Read-only production investigation does not authorize any mutation. Database writes,
credential repairs, configuration edits, container replacements and deployments each
require separate explicit authorization. The December 11 public rollout enabled concurrency admission, sanitized logging and rotation. The request-rate proposals remain in dry-run mode. SSH identity was verified independently through OCI. The public change removed only the application IP gate. The procedures below apply to future qualification.

The team withdrew the earlier global API 20/s, authentication 10/min, semantic 1/s and
report 12/min proposals. Shared time-window quotas can deny legitimate users after an attacker
consumes them. Preserve the existing Express brute-force protections and shared
60/15-minute expensive-API quota. Passive session reads, logout and revocation must
not be charged to the proposed credential-action route budget. Existing per-IP
`traffic-controls.*` request rates remain dry-run proposals, not approved defaults.

`deployment/nginx/traffic-admission.*` prepares an isolated, loopback-only native
acceptance profile: password 4 active globally / 2 per TCP peer; passkeys in a
separate 4-active lane; semantic 8 globally / 4 per peer; report execution 2 globally.
The public deployment uses these concurrency ceilings. They do not reserve memory or establish sustainable ARM64 capacity.
Semantic trials leave headroom below the provider's 32 total admitted requests
(one running plus 31 waiting); report trials leave three of the web pool's five
connections for other work. Recheck authentication cost before changing these limits.
No new application queue, model or rate-limit reset is introduced.

Slots release at request completion, avoiding a new minute-long global cooldown.
A temporary proxy RESOURCE_BUSY 503 is not an authentication denial or completed
report. The isolated profile uses internal status 529 solely for admission, mapped
to the public 503 JSON response, so existing storage/readiness 503 errors retain
their meaning. Validate this mapping on native Nginx before activation. Do not retry automatically. A saturated distributed attack can still
consume every slot; per-IP caps cannot identify verified users or guarantee fairness
behind shared NAT. Keep cheap session reads and passkey actions in independent lanes.
No claim of DDoS protection or guaranteed access is justified by this configuration.

Before use, verify the existing connection-zone names against the approved host
configuration: the sample `stanza_per_ip` and `stanza_total` zones must retain the
64-per-IP / 128-global limits and original keys. Location directives replace all
inherited limits. Do not enable limit_conn dry-run in that location: it would
silently disable those existing protections. Test the new profile on a separate
loopback server; preserve IP allow/deny, upload/PDF/multipart/storage guards, normalized
routing, trusted-proxy headers and body/time limits. Validate `nginx -t` first.

The dedicated traffic log records only timestamp, peer IP, fixed route class,
method, status, upstream status, request duration and admission outcomes. Never log
queries, bodies, cookies, authorization headers, raw URIs or arbitrary path segments.
Peer IP is personal data: keep the log private (0640), narrowly accessible and rotated.
Check all inherited/default-host logs, not just this access log. The dedicated
logrotate timer checks every minute, rotates at 5 MiB or daily, keeps 14 generations
and compresses old generations. This is a periodic threshold, not a hard disk cap;
a burst can exceed it before the next check. Preserve existing storage monitoring
and latched write protection. Replace the inherited global access log as well as
the canonical HTTPS override; cover HTTP and default-host listeners with the same
sanitized format. Remove raw request-context error-log overrides from all public
listeners only after validating diagnostic coverage. Validate logrotate with a dedicated state file and
`--debug` before an explicitly approved isolated rotation test; never target backups.

Native acceptance must use synthetic disposable data, reuse authenticated sessions,
respect all production rate feedback and run 1, 5, 10 then 25 paced clients. Compare
normal browser bootstrap and mixed reads/search/reports with and without the trial
profile, then bounded bad-logins, one busy semantic peer, shared NAT and four actual
loopback source groups (never spoof forwarding headers). Measure p50/p95/p99,
accepted/completed/rejected counts separately, CPU/RSS, provider wait/depth, pool
wait, Redis and disk. An expected safe 503 is not a successful operation. Reject
any trial that denies normal authorized navigation or materially worsens latency.
Existing Windows tests and the old ARM64 session-only burst do not qualify these caps.

Stop before instability: host available RAM below 1.5 GiB; web RSS above 1.2 GiB;
worker RSS above 400 MiB; CPU above 90% of 2 OCPUs for 30 seconds; ordinary p95
above 2 seconds in two consecutive 10-second windows; unexpected 5xx above 1%;
readiness failure; pool waiters above 10 or provider total at least 16 for 10 seconds;
free disk below 15 GiB or free inodes below 10%; test logs above 20 MiB; any unexpected
persistent change. Bound tests and observe recovery. Do not change thresholds in
production until measured results and explicit approval justify them.

Release procedure after approval: freeze the reviewed source revision, upload one
hash-checked compressed application context no larger than 5 MiB, and incrementally
build ARM64 runtime and maintenance application layers using existing pinned base,
locked dependencies and model layers. Abort a cache miss requiring a download.
Verify native offline inference, migration on a disposable database, portfolio guards,
UI continuity and restricted HTTPS before an approved replacement. Keep original
image IDs, environment and backups for rollback; never automatically roll back a
schema change. No image build, upload or production write is authorized by this note.


### Traffic acceptance targets and residual bounds

No production request budget or concurrency setting is changed by this procedure.
For normal paced traffic at each 1/5/10/25-client stage, require zero unexpected
401/403/429/RESOURCE_BUSY responses and zero unexpected 5xx. Ordinary API p95 must
be at most 500 ms and p99 at most 1 second, with no more than 25% p95 degradation
versus the same workload without trial controls (allow 50 ms absolute noise).
These are proposed acceptance targets, not measured native results. Discovery,
report pagination, status checks and unrelated active traffic share the existing
60/15-minute/IP budget; reserve 12 requests and never reset or rotate source IPs
to evade it. Pace tests, pause for real reset feedback, or classify quota-limited
completion honestly. Twenty-five simultaneous fresh logins behind one NAT are
not supported by the existing 10/15-minute login quota and are not a valid normal
acceptance expectation. Reuse sessions; measure initial authentication separately.

Measure cold inference separately. Warm vector requests must be identified as
semantic rather than rule/cache hits; target p95 at most 2 seconds and p99 at most
5 seconds for admitted paced requests, and report queue wait separately from
embedding and vector SQL. Keep all rejections and timeouts in completion totals.
Do not increase inference parallelism or ONNX threads. The 15-second provider
execution limit starts after queue wait; the 30-second load deadline is separate.
Client disconnect or proxy timeout does not guarantee cancellation of queued work.
The report's 5-second budget is checked between operations, with 2.5-second SQL
statement limits; it is not a hard end-to-end deadline including pool acquisition.

HR worker concurrency is BullMQ's default one; Communications concurrency is one
with one job/second. Retry and completed/failed retention limits do not hard-cap
pending BullMQ or durable-outbox growth. Observe pending counts, oldest pending age,
Redis bytes, outbox growth and disk. A 3-second producer-operation timeout is not
proof that every underlying operation was cancelled. These are existing limits,
not authorization to add new queues or change business workflows.

After bounded stress ends, ordinary requests must meet their normal latency target
again within 30 seconds, and task-owned inference/report work must drain within
60 seconds without restarting services or clearing counters. Legitimate requests
from another real test source must continue to complete during single-source
abuse; record shared-NAT contention separately. Fail on work persisting beyond
these bounds, lost durable jobs, account/scope crossover, or altered denial bodies.
Distributed saturation can still starve all request slots; this architecture has
no verified-identity fair scheduler and does not promise otherwise.

HTTP admission starts after the network/TLS work has reached the origin. It cannot
prevent saturation of the Oracle link, packet floods, TLS CPU exhaustion or every
many-source application flood. Scanner filtering handles only known irrelevant
paths, not arbitrary malicious intent. Do not market these controls as volumetric
DDoS protection or generate artificial traffic to evade host-idle policies.
