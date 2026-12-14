# AeroMachiningOS

[![中文](https://img.shields.io/badge/lang-中文-red)](./README.md) [![English](https://img.shields.io/badge/lang-English-blue)](./README.en.md)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E.svg)](https://nestjs.com/)
[![Vue](https://img.shields.io/badge/Vue-3.4-42b883.svg)](https://vuejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg)](https://www.postgresql.org/)
[![Coverage](https://img.shields.io/badge/statements-89.87%25_-branches-82.23%25-8cc.svg)](https://github.com/LMSEEK/AeroMachiningOS)
[![Docker](https://img.shields.io/badge/docker-compose-yes-2496ED.svg)](https://www.docker.com/)

**End-to-end ERP / MES / QMS for aerospace precision machining companies**, covering the full business cycle from inquiry → quote → order → production → inspection → delivery, plus supplier quality (SCAR / NADCAP), gauge calibration, and statistical process control (SPC).

> v1.1.0 released · v1.2.0 candidate pending acceptance (seven delivery document types / company profile / public verification / controlled stamps)

---

## ✨ Feature Highlights

| Area | Capabilities | Status |
|------|-------------|:------:|
| **Sales** | RFQ → Quote → SalesOrder → Shipment chain; multi-currency; order cockpit | ✅ |
| **Production** | ProductionOrder / WorkOrder decomposition; multi-level BOM; routing; progress reporting | ✅ |
| **Procurement** | PurchaseOrder; supplier ASL / NADCAP approval; outsourcing; payables | ✅ |
| **Quality** | IQC / In-Process / Final Inspection; SCAR 8D closure; NCR; auto CoC | ✅ |
| **SPC** | X̄/R control charts; process capability (Cp/Cpk/Pp/Ppk); alerting rules; trend | ✅ |
| **Gauges** | Master list; calibration-cycle reminders; calibration records; scrap flow; overdue stats | ✅ |
| **Inventory** | Multi-lot / serial numbers; DFARS / suspicious-part flags; transactions; safety stock; basic MRP | ✅ |
| **Compliance** | Full audit trail; electronic signature (Signature / Witness); JWT + RBAC; data-retention policies | ✅ |
| **Deliverables** | 7 aerospace bilingual PDFs: CoC, Inspection Report, FAI, Material Certificate, NCR, Delivery Note, Packing List; configurable company branding/LOGO, copy QR codes with SHA-256 verification, revocation, and controlled stamping; authorized on-demand downloads work without MinIO | ✅ |
| **API Docs** | Swagger / OpenAPI at `/api/docs` | ✅ |
| **Email Alerting** | SCAR overdue / gauge calibration due / material expiry, scheduled scan + mail | ⬜ Deferred |
| **FAIR / NADCAP / ECN / MRP-CRP** | Data models reserved | ⬜ Planned |

---

## 🏗️ Architecture

```mermaid
graph LR
    subgraph Frontend
        A1[MainLayout + Router]
        A2[31 business views]
        A3[Pinia store]
    end
    subgraph Backend
        B1[Auth · JWT · RBAC · rate limit]
        B2[34 REST Controllers]
        B3[Common audit · signature · numbering · gate]
        B4[Prisma ORM · 67 Models]
    end
    subgraph Data
        C[(PostgreSQL aeromachining DB)]
    end
    subgraph Infra
        D[Redis login throttle]
        E[MinIO attachments / certs]
    end
    A1 -->|axios / 3000| B1
    A2 -->|axios / 3000| B2
    B2 --> B3 --> B4 --> C
    B1 -.->|optional| D
    B2 -.->|optional| E
    style Frontend fill:#e3f2fd,stroke:#1976d2
    style Backend  fill:#fce4ec,stroke:#c2185b
    style Data     fill:#fff3e0,stroke:#ef6c00
    style Infra    fill:#e8f5e9,stroke:#388e3c
```

**Docker Compose production stack (6 services)**: `postgres` · `redis` · `minio` · `minio-init` · `backend` · `web(nginx)`

---

## 🧩 Tech Stack

| Layer | Tech | Version |
|-------|------|---------|
| Frontend | Vue · Vite · Element Plus · Pinia · TypeScript | 3.4 / 5 / 2.5 / 2.1 / 5.8 |
| Backend | NestJS · Prisma · Passport-JWT · Class-Validator · PDFKit | 10 / 5.12 / 4 / 0.14 / 0.21 |
| Data | PostgreSQL · Redis · MinIO | 16 · 7 · latest |
| Testing | Jest (backend) · Vitest (frontend) · Supertest | 29 · 3 · 6 |
| Quality Gates | GitHub Actions CI · branch coverage ≥ 80% · Docs Gate | — |
| Deployment | Docker Compose · Nginx · self-signed HTTPS | — |

---

## 📁 Repository Layout

```
AeroMachiningOS/
├── backend/                    # NestJS API (port 3000)
│   ├── src/
│   │   ├── auth/               # Login / JWT / rate limit
│   │   ├── common/             # Audit · signature · numbering · gate · alert webhook
│   │   ├── master-data/        # Customer · Supplier · Material · Product · Equipment · WorkCenter · Gauge
│   │   ├── rfq/ · quote/ · sales-order/ · shipment/   # Sales chain
│   │   ├── procurement/ · outsourcing/                 # Purchase / Outsourcing
│   │   ├── production/ · work-orders/                  # Production
│   │   ├── inventory/ · mrp/                           # Inventory / MRP
│   │   ├── quality/          # IQC · Inspection · SPC · CoC · FAI
│   │   ├── gauges/           # Gauge calibration
│   │   ├── engineering/ · finance/ · storage/ · traceability/
│   │   ├── company/          # Company profile · public verification · revocation
│   │   ├── prisma/           # Prisma module
│   │   └── main.ts · app.module.ts
│   ├── prisma/
│   │   ├── schema.prisma     # 67 models
│   │   ├── migrations/       # Postgres migrations
│   │   ├── legacy-sqlite-migrations/   # Historical SQLite migrations (deprecated)
│   │   └── seed.ts           # Admin seed + demo business data
│   └── scripts/
│       ├── backup-db.mjs     # Transactional Prisma → JSON full backup
│       ├── restore-db.mjs    # Restore + per-table row verification
│       ├── migrate-sqlite-to-postgres.mjs   # One-off SQLite → Postgres migration
│       └── AeroMachiningOS-API-Test.postman_collection.json
├── frontend/                   # Vue 3 SPA (port 5173 dev / 80 prod)
│   └── src/
│       ├── views/            # 31 business views
│       ├── router/ · stores/ · api/ · layouts/
│       └── types/
├── docker-compose.yml          # Production orchestration
├── .env.example                # Root (docker compose variables)
├── backend/.env.example        # Backend local-run variables
├── deploy/                     # Production ops (secrets / certs / crontab)
├── docs/
│   ├── architecture/          # System / Module map / ER
│   ├── deployment/            # Docker / Backup-restore / Production checklist
│   ├── opens/                 # ROADMAP · KNOWN-ISSUES · TECH-DEBT
│   ├── versions/              # v1.0.0 / v1.1.0 / v1.2.0 release notes
│   └── CHANGELOG.md
└── .github/workflows/          # CI · Docs Gate
```

---

## 🚀 Getting Started

### Option 1: Docker Compose (recommended for production)

```bash
# 1. Copy templates
cp .env.production.example .env
cp backend/.env.example backend/.env
# Edit .env — change at least POSTGRES_PASSWORD / JWT_SECRET / MINIO_ROOT_PASSWORD

# 2. Generate secrets (one time)
bash deploy/gen-secrets.sh

# 3. Start
docker compose up -d --build

# 4. Check service health
docker compose ps
```

Once healthy:

| Service | URL |
|---------|-----|
| Web UI | `http://<host>/` or HTTPS |
| API root | `http://<host>:3000/` |
| Swagger | `http://<host>:3000/api/docs` |
| MinIO Console | `http://<host>:9001/` |

### Option 2: Local development (Windows / macOS / Linux)

Prerequisites: **Node.js ≥ 22** · **PostgreSQL 16** · (optional) Redis / MinIO.

```powershell
# Windows PowerShell
# 1. Enter backend
cd backend

# 2. Install dependencies (pnpm preferred)
pnpm install      # or npm install

# 3. Copy env template
Copy-Item .env.example .env
# Edit .env: point DATABASE_URL at your local Postgres; set JWT_SECRET to a long random string;
# leave MINIO empty if not configured — delivery docs will gracefully skip object-storage attachment.

# 4. Prisma migrate + generate + seed
npx prisma migrate deploy
npx prisma generate
npx prisma db seed

# 5. Start backend (port 3000)
npm run start:dev

# 6. New terminal — start frontend (port 5173)
cd ../frontend
pnpm install        # or npm install
npm run dev
```

Open `http://localhost:5173` in your browser, Swagger at `http://localhost:3000/api/docs`.

### Default admin account

| Field | Value | Note |
|-------|-------|------|
| Username | `admin` | created by seed |
| Initial password | **Dev**: set in `backend/.env` as `ADMIN_INITIAL_PASSWORD` (applied on first `prisma db seed`). **Production**: leave blank and a random password is generated and printed to the backend log. | change after first login |

> ⚠️ **Never hardcode real passwords in public repositories or docs.** All sensitive values must be injected via `.env` or Docker secrets.

---

## 🛠️ Database Backup & Restore

Transactional Postgres backup / restore scripts are built in, exported as JSON (crash-consistent snapshot via Prisma transaction):

```bash
cd backend
npm run db:backup    # → backups/postgres-<dbname>-<timestamp>.json
npm run db:restore backups/postgres-xxx.json --yes   # without --yes prints plan and exits
```

⚠️ **Project rule: always back up before any database change; verify per-table row counts after restore**. See [`docs/deployment/BACKUP-RESTORE.md`](./docs/deployment/BACKUP-RESTORE.md).

---

## 🏢 Company Branding, PDF Verification & Controlled Stamping

### Company profile

An administrator can open **System → Company Profile & Stamp** to maintain bilingual company names/addresses, phone, email, website, LOGO, and stamp image. The system never invents these values; missing fields remain neutral placeholders on the PDF. LOGO/stamp uploads must be genuine PNG/JPEG files up to 2 MB and are stored as database binary data, without MinIO. Regular signed-in users can read the text profile and the backend can use images internally during PDF generation, but cannot retrieve LOGO/stamp data URLs through the profile API.

In production, set **Verification page base URL** to a public HTTPS URL such as `https://your-domain.com/verify`; a site root or full copy URL is also accepted. When the company URL is blank, the backend uses `FRONTEND_BASE_URL`; if neither is configured, issuance fails with a configuration error instead of trusting an arbitrary request origin. Only non-production environments may derive the URL from the request `Origin`, with `http://localhost:5173` as the final development fallback; that fallback must not be used for real deliveries.

### Copy verification and revocation

- Every authorized download of the seven delivery document types creates an independent `DV-YYYYMMDD-random` copy number, QR code, and SHA-256 issuance record. Repeated downloads of the same business file are separate copies. Delivery notes and packing lists downloaded before release are marked `DRAFT` and only support draft-integrity checks, not proof of formal release; released documents have `VALID` status.
- Recipients can open `https://<frontend-host>/verify/<copy-number>` without signing in to check issuance/revocation status and upload the **original electronic PDF** for hash comparison. Public responses exclude customer, product, quantity, price, internal issuer, and stored hash values.
- In the shipment **Documents/Release** drawer, administrators can inspect copies, revoke one copy, or revoke all non-revoked copies (including drafts) matching shipment + document type + business document number. A 2–300 character reason and an audit record are required; repeated revocation is idempotent and does not add another status-change audit entry.
- Download responses expose `X-Verification-No`, `X-PDF-SHA256`, and `X-Verification-Url`. If the verification record cannot be persisted, the PDF download fails rather than returning an unverifiable document.

### Stamp conditions and limitations

A stamp is drawn once in the template's fixed signature area only when **an image exists + the master switch is on + this download explicitly requests `stamp=true` + the shipment is RELEASED**. Drafts are never stamped. There is no smart stamp positioning and no verification of stamp ownership, authorization, or authenticity.

> ⚠️ QR codes, copy numbers, and SHA-256 help verify system issuance, detect changes to the electronic PDF after issuance, and track revocation. They **cannot identify or prevent exact color photocopies, photographs, scanning, or copying, and are not a CA digital signature or trusted timestamp**. Important paper documents still require authorized signatures, physical stamps, cross-page seals, controlled printing, and delivery records.

API summary: `GET/PATCH /company/profile`, `GET /company/verifications/shipment/:shipmentId`, `POST /company/verifications/:verificationNo/revoke`, `POST /company/verifications/revoke-document`, `GET /public/verify/:verificationNo`, and `POST /public/verify/:verificationNo/pdf`.

---

## 📚 Documentation Index

| Doc | Description |
|-----|-------------|
| [`docs/opens/ROADMAP.md`](./docs/opens/ROADMAP.md) | Release roadmap |
| [`docs/CHANGELOG.md`](./docs/CHANGELOG.md) | Changelog |
| [`docs/architecture/SYSTEM-OVERVIEW.md`](./docs/architecture/SYSTEM-OVERVIEW.md) | System architecture |
| [`docs/architecture/DATABASE-ER.md`](./docs/architecture/DATABASE-ER.md) | DB ER diagram |
| [`docs/architecture/MODULE-MAP.md`](./docs/architecture/MODULE-MAP.md) | Module dependency map |
| [`docs/deployment/DOCKER-COMPOSE.md`](./docs/deployment/DOCKER-COMPOSE.md) | Docker deployment guide |
| [`docs/deployment/BACKUP-RESTORE.md`](./docs/deployment/BACKUP-RESTORE.md) | Backup / restore |
| [`docs/deployment/PRODUCTION-CHECKLIST.md`](./docs/deployment/PRODUCTION-CHECKLIST.md) | Production checklist |
| [`docs/operations/MONITORING.md`](./docs/operations/MONITORING.md) | Monitoring |
| [`docs/operations/TROUBLESHOOTING.md`](./docs/operations/TROUBLESHOOTING.md) | Troubleshooting |
| [`docs/commercial/FEATURE-MATRIX.md`](./docs/commercial/FEATURE-MATRIX.md) | Feature matrix |

---

## 🗺️ Roadmap

| Version | Theme | Status | Release Notes |
|---------|-------|:------:|---------------|
| v1.0.0 | Core business loop · production ready | ✅ | [v1.0.0/README.md](./docs/versions/v1.0.0/README.md) |
| v1.1.0 | Swagger · SPC · Postgres migration · MinIO delivery docs | ✅ Released | [v1.1.0/README.md](./docs/versions/v1.1.0/README.md) |
| v1.2.0 | Seven delivery document types · packaging · company profile · public verification · controlled stamps | 🟡 Candidate | [v1.2.0/README.md](./docs/versions/v1.2.0/README.md) |
| v1.3.0 | AS9102 FAIR PDF · serial-unit timeline · ECN impact analysis · MRP/CRP | ⬜ Planned | — |
| v2.0 | Multi-tenant SaaS · PWA · BI · compliance extensions | ⬜ Long-term | — |

See [`docs/opens/ROADMAP.md`](./docs/opens/ROADMAP.md) for details.

---

## 🤝 Contributing

Issues and PRs welcome. Before submitting:

1. Keep branch coverage ≥ 80% (CI gate enforces it)
2. For user-visible changes, update `docs/CHANGELOG.md` (CI Docs Gate)
3. Before DB changes, back up first; after migration, verify per-table row counts (team rule)

---

## 📄 License

[MIT](./LICENSE) © AeroMachiningOS Contributors
