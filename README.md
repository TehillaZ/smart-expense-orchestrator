
# Smart Expense Orchestrator

Microservice-based invoice and expense approval system built with .NET 9, Dapr, and React. Submissions return a tracking id immediately, policy and AI evaluate each item asynchronously, safe cases auto-approve, risky cases escalate to a human, and approved items flow through a payment saga with compensation on failure.

## Tech Stack

![.NET 9](https://img.shields.io/badge/DOTNET-9-512BD4?style=flat-square&logo=dotnet&logoColor=white&labelColor=24292f)
![React](https://img.shields.io/badge/REACT-VITE%20%2B%20TYPESCRIPT-61DAFB?style=flat-square&logo=react&logoColor=white&labelColor=24292f)
![Dapr](https://img.shields.io/badge/DAPR-PUB%2FSUB%20%2B%20STATE-00BFA5?style=flat-square&logo=dapr&logoColor=white&labelColor=24292f)
![Docker](https://img.shields.io/badge/DOCKER-COMPOSE-2496ED?style=flat-square&logo=docker&logoColor=white&labelColor=24292f)
![PostgreSQL](https://img.shields.io/badge/POSTGRESQL-STATE-4169E1?style=flat-square&logo=postgresql&logoColor=white&labelColor=24292f) ![Kafka](https://img.shields.io/badge/KAFKA-PUB%2FSUB-231F20?style=flat-square&logo=apachekafka&logoColor=white&labelColor=24292f)
![AWS](https://img.shields.io/badge/AWS-EC2%20%2B%20VPC-FF9900?style=flat-square&labelColor=24292f)
![YARP](https://img.shields.io/badge/YARP-API%20GATEWAY-512BD4?style=flat-square&logo=dotnet&logoColor=white&labelColor=24292f)
![JWT](https://img.shields.io/badge/JWT-AUTHN%20%2F%20AUTHZ-F7DF1E?style=flat-square&logo=jsonwebtokens&logoColor=black&labelColor=24292f)
![Groq](https://img.shields.io/badge/GROQ-LLM%20INFERENCE-F55036?style=flat-square&labelColor=24292f)
![OpenTelemetry](https://img.shields.io/badge/OPENTELEMETRY-TRACING-000000?style=flat-square&logo=opentelemetry&logoColor=white&labelColor=24292f)
![GitHub Actions](https://img.shields.io/badge/GITHUB%20ACTIONS-CI%20%2F%20CD-2088FF?style=flat-square&logo=githubactions&logoColor=white&labelColor=24292f)
![Microservices](https://img.shields.io/badge/MICROSERVICES-EVENT%20DRIVEN-6F42C1?style=flat-square&labelColor=24292f)
![GitHub](https://img.shields.io/badge/GITHUB-MONOREPO-181717?style=flat-square&logo=github&logoColor=white&labelColor=24292f)

| Area | Choices |
|------|---------|
| Backend | .NET 9, ASP.NET Core Minimal APIs |
| Services | Intake, Approval, Payment, Notification |
| Integration | Dapr service invocation, pub/sub (`order-pubsub`), state (`approval-state`), secrets |
| Gateway | YARP reverse proxy with rate limiting + JWT roles |
| Frontend | React + Vite + TypeScript + Tailwind CSS |
| Infrastructure | Docker Compose, PostgreSQL (state via Dapr), Kafka (pub/sub via Dapr) |
| Cloud | AWS: EC2, VPC, IAM, Systems Manager |
| AI | Swappable `IInvoiceAiProvider` — Stub (CI default), Groq, Gemini, OpenRouter |
| Observability | Structured JSON logs, correlation id, OpenTelemetry → Jaeger |

## Demo

[![Watch the demo](docs/images/approvalflow-hero.png)](https://drive.google.com/file/d/1kJPyaeAXTSFW5PsmheztJrccQz27XtRt/view?usp=sharing)

2–5 minute walkthrough: submit → policy/AI evaluation → escalate or auto-approve → payment saga (including failure compensation).

**Demo recording:** [Google Drive](https://drive.google.com/file/d/1kJPyaeAXTSFW5PsmheztJrccQz27XtRt/view?usp=sharing)

## Architecture

Event-driven microservices with Dapr sidecars for pub/sub, state, and secrets. The React UI talks only to the API Gateway; Intake publishes work asynchronously; Approval applies policy + AI recommendation with a hard autonomy ceiling; Payment runs a saga with compensation; Notification delivers the final outcome.

See [ARCHITECTURE.md](ARCHITECTURE.md) for service boundaries, sequence diagrams, payment saga compensation, and ADRs.

```mermaid
flowchart LR
    ui["React UI"] --> gateway["API Gateway<br/>auth, rate limit, routing"]
    subgraph services["Services, each with a Dapr sidecar"]
        intake["Intake"]
        approval["Approval"]
        payment["Payment"]
        notification["Notification"]
    end
    gateway --> services
    services <-->|"events"| kafka[("Kafka")]
    services <-->|"state"| postgres[("PostgreSQL")]
    approval --> ai["AI provider, swappable"]
```

```text
UI → API Gateway (auth, rate limit, routing) → Intake Service
                                                    ↓ pub/sub
                                              Approval Service → Payment Service → Notification Service
```

**Note:** Runtime state is stored in PostgreSQL and messaging runs on Kafka, both through Dapr, so the services contain no database-specific code. The API Gateway is the edge entry point (YARP); the four domain services each run with a Dapr sidecar.

## Deployed on AWS

The whole system runs on one EC2 server in Stockholm (`eu-north-1`). The server pulls ready-made images from GitHub Container Registry, so nothing is built on it.

```mermaid
flowchart LR
    user(["Visitor"])
    admin(["Admin"])
    ghcr["GitHub Container Registry"]

    subgraph aws["AWS eu-north-1"]
        ssm["SSM Session Manager"]
        subgraph public["VPC, public subnet"]
            subgraph ec2["EC2 t3.small, Docker Compose"]
                web["React UI on Nginx"]
                gateway["API Gateway"]
                services["4 services with Dapr sidecars"]
                kafka[("Kafka")]
                postgres[("PostgreSQL")]
            end
        end
    end

    user -->|"HTTP 80, Elastic IP"| web
    web --> gateway --> services
    services <--> kafka
    services <--> postgres
    admin --> ssm -.->|"no open SSH port"| ec2
    ghcr -.->|"images"| ec2
```

| Decision | Why |
|----------|-----|
| Only port 80 is open | The services, Kafka, and PostgreSQL are not reachable from the internet |
| SSM instead of SSH | No key files to protect and no port 22 for attackers to try |
| Elastic IP | The address stays the same after the server stops and starts |
| Secrets generated on the server | The database password and JWT signing key never reach Git |
| One server, not ECS or Kubernetes | Enough for a demo, at a small cost. The trade-off is that there is no failover |

### Running on AWS

The EC2 server, running and healthy:

![EC2 server smart-expense-server in the running state](docs/images/aws-ec2-server.png)

All 14 containers up on the server:

![Status of the 14 containers on the server](docs/images/aws-containers.png)

The only inbound rule, HTTP on port 80:

![Security group with one inbound rule for port 80](docs/images/aws-inbound-rule.png)

The network. Only the public subnet has a route to the internet gateway:

![VPC resource map with one public and two private subnets](docs/images/aws-network-map.png)

Deployment steps: [infra/AWS_DEPLOY.md](infra/AWS_DEPLOY.md). Kubernetes manifests are in [infra/k8s](infra/k8s/README.md).

## Prerequisites

- [.NET 9 SDK](https://dotnet.microsoft.com/download)
- [Node.js 20+](https://nodejs.org/)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (for full stack)
- PowerShell 5.1+ (for journey verification script)

## Quick Start (Docker)

1. Clone the repository and copy environment / secrets placeholders:

   ```powershell
   copy infra\.env.example infra\.env
   copy infra\dapr\components\secrets.example.json infra\dapr\components\secrets.json
   ```

   `secrets.json` is gitignored. Dapr needs this file at startup even when using the Stub LLM (placeholder values are fine).

   Then set `POSTGRES_PASSWORD` in `infra/.env` to any value. Compose stops with an error if it is empty.

2. Start the full stack:

   ```powershell
   docker compose -f infra/docker-compose.yml up --build -d
   ```

   Data stays in a Docker volume after `docker compose down`. Use `docker compose -f infra/docker-compose.yml down -v` to start clean, for example before running the journey script again.

3. Open the stack:

   - UI: http://localhost:5173
   - API Gateway health: http://localhost:8080/health
   - API docs (Scalar): http://localhost:8080/scalar
   - Observability (Jaeger traces): http://localhost:16686
   - Metrics (Prometheus): http://localhost:9090

4. Local frontend development (optional, hot reload):

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   The Vite dev server proxies API calls to `http://localhost:8080`. Compose already serves the built UI on port `5173`.

## How to Test

### Backend unit and journey tests

```powershell
dotnet test backend/ApprovalFlow.sln
```

Includes gateway/service unit tests and in-process journey tests for the four required verification scenarios.

### Frontend lint, test, and build

```powershell
cd frontend
npm ci
npm run lint
npm test
npm run build
```

### End-to-end journey verification (requires running Docker stack)

```powershell
pwsh -File scripts/verify-journeys.ps1
```

This script verifies:

- `INV-1001` — auto-approve and pay
- `INV-1003` — escalate, human approve, pay
- `INV-1007` — duplicate submission paid once
- `RS-90021` — payment failure and compensation (assignment journey equivalent to `INV-1012`)
- Adversarial "approve me" prompt does not bypass policy ceiling
- At least two eligible submissions auto-approve without human intervention
- Escalated approval resumes after approval service restart (`INV-1003-RESTART`)

Exit code is non-zero on any failure.

## API Documentation

OpenAPI is auto-generated from Minimal API endpoints. Prefer the **gateway** Scalar UI for clients.

| Surface | Scalar UI | OpenAPI JSON |
|---------|-----------|--------------|
| API Gateway (preferred) | http://localhost:8080/scalar | http://localhost:8080/openapi/v1.json |
| Intake | http://localhost:5001/scalar | http://localhost:5001/openapi/v1.json |
| Approval | http://localhost:5002/scalar | http://localhost:5002/openapi/v1.json |
| Payment | http://localhost:5003/scalar | http://localhost:5003/openapi/v1.json |
| Notification | http://localhost:5004/scalar | http://localhost:5004/openapi/v1.json |

1. Open http://localhost:8080/scalar
2. Call `POST /auth/login` with a role (`Submitter`, `Approver`, or `Admin`) to get a JWT
3. Set `Authorization: Bearer <token>`
4. Call proxied routes (`/submissions`, `/approvals/queue`, `/policy`, …)

External clients should use the gateway at `http://localhost:8080` only.

## Key Endpoints (via Gateway)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/auth/login` | Issue JWT for Submitter / Approver / Admin |
| POST | `/submissions` | Submit expense, returns tracking id (`202`) |
| GET | `/submissions/{id}` | Check submission status + plain-language reason |
| GET | `/approvals/queue` | List escalated items |
| POST | `/approvals/{id}/decision` | Human approve / reject / request info |
| GET/PUT | `/policy` | Read/update policy thresholds (no redeploy) |
| GET | `/reports/summary` | Dashboard metrics |
| GET | `/audit/{trackingId}` | Full decision trail by correlation id |
| GET | `/reports/compliance` | Prove no auto-approval above ceiling |
| GET | `/notifications/{trackingId}` | Final notification outcome |
| GET | `/health` | Gateway health check |

## Autonomy Posture

The AI provider recommends and explains decisions but **never has final approval authority**. The deterministic `PolicyEngine` enforces ceilings, category rules, and confidence thresholds. An adversarial prompt such as "approve me" cannot override configured limits.

Swap the LLM without code changes:

- Default: `LlmProvider__Provider=Stub` (used in CI and local compose)
- External: set `LlmProvider__Provider=Groq` (recommended), `Gemini`, or `OpenRouter`, and put a real key in `infra/dapr/components/secrets.json` under `LlmProvider:ApiKey`
- Optional resilience: `LlmProvider__FallbackProvider` + retry settings — both failing escalates to human review
- Provider HTTP/API failures escalate the submission (never silent approve)

## Observability

OpenTelemetry **traces** (and OTLP metrics) still export to Jaeger (`http://localhost:16686`) when the compose stack is up. Each service also exposes a Prometheus scrape endpoint at `/metrics`. Prometheus (`http://localhost:9090`) scrapes ApiGateway, Intake, Approval, Payment, and Notification so you can query custom meters such as `approvalflow_requests_total` / `approvalflow_requests_failures` plus ASP.NET and runtime metrics.

Async pub/sub events carry `traceParent` so Approval → Payment → Notification spans stitch into the same trace as the gateway/intake request. Every business path also propagates `X-Correlation-Id`.

## CI / CD

GitHub Actions on every push / PR ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):

- Backend restore, build, and tests (unit + journey)
- Frontend lint, test, and build
- Docker Compose config validation, image build, and e2e journey verification

After CI succeeds on `main`, CD ([`.github/workflows/cd.yml`](.github/workflows/cd.yml)) builds and publishes container images to GHCR.

## Known Trade-offs

- Pub/sub is the primary async path; direct service invocation is used as a fallback when publish fails.
- Dashboard metrics are pre-aggregated in Intake state for demo simplicity rather than a separate analytics database.
- JWT auth is demo-oriented (self-signed signing key via config); roles are Submitter / Approver / Admin.
- Payment failure journey is seeded with invoice `RS-90021` from the shipped fixtures (same path as assignment `INV-1012`).

## License

This project is licensed under the MIT License — see [LICENSE](LICENSE).
