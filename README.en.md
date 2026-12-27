# AeroMachiningOS

[![中文](https://img.shields.io/badge/lang-中文-red)](./README.md) [![English](https://img.shields.io/badge/lang-English-blue)](./README.en.md)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue.svg)](https://www.typescriptlang.org/)
[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E.svg)](https://nestjs.com/)
[![Vue](https://img.shields.io/badge/Vue-3.4-42b883.svg)](https://vuejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg)](https://www.postgresql.org/)
[![Coverage](https://img.shields.io/badge/statements-89.52%25_-branches-82.28%25-8cc.svg)](https://github.com/LMSEEK/AeroMachiningOS)

**End-to-end ERP / MES / QMS for aerospace precision machining shops.**

This is not just a scheduling tool — it turns the **compliance demands of the AS9100 aerospace quality management system** (First Article Inspection, Nonconformance control, serialized traceability, certificates of conformity, audit evidence chains) into a ready-to-run business loop.

---

## Why this exists

The hardest part of aerospace precision machining is not **"making the part"** — it's **"being able to prove how you made it."**

- When a customer audits your shop, they expect you to pull, within ~30 minutes: the First Article Inspection report (FAI / AS9102), material certificates, lot traceability records, NCR disposition records, and the CoC for a given batch.
- NADCAP special-process accreditation (heat treat, surface treatment, NDT) demands traceable, proactive tracking of tank solution analysis, Furnace Temperature Uniformity Surveys (TUS), and NDT personnel qualifications.
- When a quality issue surfaces, you must trace from a single serial number back to: which material lot, which machine, which operator, which inspection record, which shipment.

In reality, many aerospace tier-n shops run on **"ERP for bookkeeping + Excel for inspection records + paper traveler cards"** — scrambling to backfill documents before audits.

AeroMachiningOS fills that gap: it makes the aerospace compliance evidence chain a native software capability, so small precision-machining shops can actually afford and run it.

---

## Screenshots

**Dashboard · NADCAP compliance expiry alerts** (tank solution FAILED with 2 days left, NDT personnel certificate with 3 days left — the system watches special-process recert items for you)

![Dashboard with NADCAP expiry alerts](./screenshots/01-dashboard.jpg)

**Scheduling Gantt chart** (drag scheduling, equipment-fault marking, conflict detection, shift)

![Scheduling Gantt chart](./screenshots/02-gantt.jpg)

**Serial-number full-lifecycle traceability timeline** (type in one SN, instantly reverse-trace work-order creation → first-article inspection → outsourcing-return inspection)

![Serial-number traceability timeline](./screenshots/03-traceability.jpg)

---

## How the AS9100 compliance logic lands

### 1. Nonconformance control (NCR / MRB closed loop)

```
Inspection rejects a part → auto-generate NCR (OPEN)
  → MRB review picks a disposition (REWORK / REPAIR / USE_AS_IS / SCRAP)
  → REWORK/REPAIR: must link a rework work-order AND pass reinspection (or be waived) before close
  → Close: electronic signature + audit trail
```

**Key design**: an NCR is not "log it and move on" — it's gated by a state machine. Without MRB disposition, without a linked rework order, without a passed reinspection, the system **refuses to close**. This is exactly AS9100 §8.7 control of nonconforming outputs.

### 2. Serial-number full-lifecycle traceability (ProductUnit)

One unique SN per serialized product, across its whole life:

```
In-process (IN_PROCESS) → Completed (COMPLETED) → Shipped (SHIPPED) → or Scrapped (SCRAPPED)
```

- **Forward trace**: Production order → work order → serial number → shipment → which customer received it.
- **Reverse trace**: A returned SN instantly reverses to — which material lot (MaterialLot), which machine, which inspection record, who shipped it. During an audit, type in one serial number and the timeline page renders the full chain.

### 3. Delivery certificates & document evidence chain (CoC + PDF verification)

Seven bilingual aerospace PDFs travel with every shipment (CoC, inspection report, FAI, material certificate, closed NCR, delivery note, packing list):

- Every download mints an **independent copy number + QR code + SHA-256 issuance record**.
- The receiver visits a public verification page `https://<domain>/verify/<copy-no>` — no login needed — to verify authenticity and detect any post-issuance tampering.
- An admin can revoke a copy (with a reason, written to audit) — but revocation **does not block re-issuing a fresh copy**, matching controlled-document logic.

### 4. NADCAP special-process monitoring

- Tank solution analysis (chemical processing), Furnace Temperature Uniformity (TUS), NDT personnel qualification certificates.
- Items due within 30 days surface automatically on the Dashboard — no manual calendar watching.
- The system tracks the key items that decide your next NADCAP recert audit.

### 5. Quality gate

Reported quantities, key characteristics, mandatory inspection operations are **hard release gates**, not optional reminders:

- Reported quantity (good + defect) hasn't reached planned quantity → completion is refused.
- Mandatory inspection operation without a PASSED / WAIVED record → completion is refused.
- Not all key characteristics inspected and passed → completion is refused.

The **same** gate logic is shared by auto-completion-on-report, inspection approval, and shipment release — so every entry point judges consistently.

### 6. Compliance foundation: audit log + e-signature + RBAC

- **Full audit trail**: who, when, changed what from what to what — permanently logged.
- **Electronic signature**: critical actions (closing an NCR, releasing a shipment) require a password re-signature, satisfying AS9100's "traceable accountability".
- **RBAC**: admin / quality / planner / purchaser / viewer — different menus and buttons per role.

---

## ✨ Capability overview

| Domain | Core capability | Compliance anchor |
|--------|----------------|:-----------------:|
| **Sales chain** | RFQ → Quote → SalesOrder → Shipment; multi-currency | Traceable orders |
| **Production** | Work-order explosion, routing, reporting, completion; **scheduling Gantt** (drag / conflict detection / shift / equipment-fault) | Controlled WIP |
| **Quality** | IQC / in-process / final inspection; SPC (X̄/R, Cp/Cpk); **NCR/MRB loop**; auto CoC | §8.7 nonconformance |
| **First article** | AS9102 FAI report (Form 1/2/3 data model) | §8.5.1 FAI |
| **Traceability** | Lot + serial-number bidirectional timeline | §8.5.2 identification & traceability |
| **Deliverables** | 7 bilingual aerospace PDFs + copy QR + SHA-256 verification + controlled stamp | Delivery evidence chain |
| **NADCAP** | Tank solution / TUS / NDT personnel expiry alerts | Special-process accreditation |
| **Gauge calibration** | Auto cycle reminders, overdue statistics | Measurement-resource control |
| **Procurement** | Amount-tiered approval (<5k auto / 5k-50k supervisor / ≥50k GM) | Internal control |
| **Suppliers** | ASL admission, NADCAP status, SCAR 8D loop | §8.4 external provision |
| **Foundation** | Audit log / e-signature / JWT+RBAC / retention policy | Generic system requirements |

---

## 🏗️ Architecture

```mermaid
graph LR
    subgraph Frontend
        A1[Vue 3 + Element Plus]
    end
    subgraph Backend
        B1[NestJS · JWT · RBAC · rate-limit]
        B2[34 REST Controllers · Swagger]
        B3[Common audit · signature · quality gate · numbering]
        B4[Prisma ORM · 67 Models]
    end
    subgraph Data
        C[(PostgreSQL)]
    end
    subgraph Infra
        D[(Redis)] -.-> B1
        E[(MinIO)] -.-> B2
    end
    A1 -->|axios / 3000| B1
    B2 --> B3 --> B4 --> C
    style Frontend fill:#e3f2fd,stroke:#1976d2
    style Backend  fill:#fce4ec,stroke:#c2185b
    style Data     fill:#fff3e0,stroke:#ef6c00
```

**Docker Compose production (6 services)**: `postgres` · `redis` · `minio` · `minio-init` · `backend` · `web(nginx)`

---

## 🚀 Quick start

> 👉 **Want it running in 5 minutes? See [QUICKSTART.md](./QUICKSTART.md)** (clone-friendly, exact commands, no Docker).

Below are the two full deployment options.

### Option A: Docker Compose (production recommended)

```bash
cp .env.production.example .env
cp backend/.env.example backend/.env
# set strong passwords: POSTGRES_PASSWORD / JWT_SECRET / MINIO_ROOT_PASSWORD

bash deploy/gen-secrets.sh      # one-time secrets
docker compose up -d --build
docker compose ps
```

| Service | URL |
|---------|-----|
| Frontend | `http://<host>/` |
| Backend API | `http://<host>:3000/` |
| Swagger | `http://<host>:3000/api/docs` |

### Option B: Local development (Windows / macOS / Linux)

Prereqs: **Node.js ≥ 22** · **PostgreSQL 16** · (optional) Redis / MinIO.

```powershell
cd backend
pnpm install                       # or npm install
Copy-Item .env.example .env        # edit DATABASE_URL / JWT_SECRET
npx prisma migrate deploy
npx prisma generate
npx prisma db seed                 # init admin + demo data

npm run start:dev                  # backend :3000

cd ../frontend
pnpm install
npm run dev                        # frontend :5173
```

Open `http://localhost:5173`, Swagger at `http://localhost:3000/api/docs`.

### Default accounts

| Role | Purpose |
|------|---------|
| `admin` | Full access (password in `backend/.env` `ADMIN_INITIAL_PASSWORD`; production auto-generates a random one printed to the log) |
| `quality` / `planner` / `purchaser` / `viewer` | RBAC demo accounts, each sees quality / planning / procurement / read-only menus |

> ⚠️ In production: change default passwords, set a strong JWT_SECRET, and configure the verification-page URL to a public HTTPS address.

---

## 🛠️ Tech stack

| Layer | Tech |
|-------|------|
| Frontend | Vue 3 · Vite · Element Plus · Pinia · TypeScript |
| Backend | NestJS · Prisma · Passport-JWT · Class-Validator · PDFKit |
| Data | PostgreSQL 16 · Redis · MinIO |
| Tests | Jest (backend ~930 tests) · Vitest (frontend ~40 tests) · Supertest |
| Gates | CI branch coverage ≥ 80% · Docs Gate |

---

## 🗺️ Roadmap

| Version | Theme | Status |
|---------|------|:------:|
| v1.2.0 | Seven delivery PDFs · company brand · public verification · controlled stamps | ✅ released |
| v1.4.0 | Scheduling Gantt suite (drag / conflict / shift / equipment fault) · amount-tiered procurement approval · serial traceability timeline | ✅ |
| v1.5.0 | **P1 drawing-change bubble compare** · **P2 mobile (phone reporting / operation transfer / boss dashboard / iOS)** · **P3 multi-machine concurrency field test** | ⬜ planned |
| v2.0 | Multi-tenant SaaS · mobile PWA · BI · open API | ⬜ future |

See [`docs/opens/ROADMAP.md`](./docs/opens/ROADMAP.md).

---

## 🤝 Contributing

Issues and PRs welcome. This project especially needs people with hands-on **aerospace quality (AS9100 / NADCAP) experience** — code is easy, the shop-floor compliance details are hard.

Before submitting:
1. Branch coverage ≥ 80% (CI gate enforced)
2. User-visible changes: update `docs/CHANGELOG.md` (CI Docs Gate)
3. Before any DB change: back up first, then verify row counts table by table after migration

---

## 💼 Commercial edition & support

This repository is the **open-source core** of AeroMachiningOS (MIT) — it already runs the complete aerospace-compliance business loop.

If your shop also needs these **production-grade capabilities**, we offer a commercial edition and implementation services:

| Capability | Description |
|-----------|-------------|
| 📱 **Mobile PWA** | phone work reporting, inter-operation handoff, inspection entry, real-time manager dashboard (incl. iOS) |
| 📐 **Drawing-change bubble comparison** | diff markers between old/new drawings, key characteristics & dimensions annotated on drawings |
| 🏭 **Multi-machine / multi-shop deployment** | concurrency testing, high availability, ERP integration (Kingdee / Yonyou) |
| 🛠️ **Implementation & customization** | go-live, training, process-route customization, development validation |

> The open-source core is free forever. Commercial capabilities fund continued maintenance — your support feeds back into the open-source core.

For needs or partnership: open an Issue or contact the maintainer.

---

## 📄 License

[MIT](./LICENSE) © AeroMachiningOS Contributors

> This project started with one goal: let precision-machining shops that currently rely on paper traveler cards to survive customer audits, finally own a system that can present real evidence when audited. If you're in this industry — let's make it solid together.
