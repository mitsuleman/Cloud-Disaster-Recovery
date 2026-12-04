# System Architecture — Cloud Disaster Recovery System

![Cloud Disaster Recovery Architecture](./architecture.png)

## 1. Architectural Overview

The **Cloud Disaster Recovery System (CloudGuard DR)** follows a three-tier cloud architecture:

1. **Presentation Layer (`frontend/`)**:
   - Built with **React.js**, **HTML/CSS/JavaScript**, and **Recharts**.
   - Provides a SaaS/AWS-Console-style interface with live KPI cards, Primary Storage record CRUD, Backup Vault history, Failure Simulation with confirmation modals, Disaster Recovery execution with progress tracking, and interactive Recharts analytics.
2. **Application & DR Orchestration Layer (`backend/`)**:
   - **Flask REST API (`app.py`)**: Exposes REST endpoints (`/api/records`, `/api/backup`, `/api/backups`, `/api/failure`, `/api/restore`, `/api/status`, `/api/analytics`, `/api/reset`) with structured HTTP status codes (`200`, `201`, `400`, `404`, `409`, `503`).
   - **DR Engine (`recovery.py`)**: Implements SHA-256 checksum integrity, snapshot replication, outage simulation, restoration timing (RTO), data-loss window calculation (RPO), and missing-record diffing.
   - **Storage Adapter (`storage.py`)**: Connects to **Floci** via `boto3` (`http://localhost:4566`) using dummy AWS credentials (`test` / `test`) and two buckets (`disaster-primary`, `disaster-backup`).
3. **Storage Layer (Floci S3 / Local Simulation Fallback)**:
   - **Primary Bucket (`disaster-primary`)**: Stores active JSON records (`records/<id>.json`). Cleared and marked `FAILED` during simulated failure.
   - **Backup Bucket (`disaster-backup`)**: Stores immutable timestamped backup snapshots (`backups/<backup_id>.json`). Remains `HEALTHY` during primary failure.

## 2. Floci Limitation & Clearly Labelled Local Simulation

On Apple Silicon (`arm64`) macOS hosts without **Docker Desktop**, **Rosetta 2** (for Floci's `darwin-amd64` binary), or **Java 25+**, the Floci server cannot run natively.

To ensure reliable, honest execution:
- At startup, `StorageBackend` probes `http://localhost:4566` using `boto3`.
- If Floci is unreachable, it switches to **Local Storage Simulation** (`backend/data/local_buckets/disaster-primary` and `disaster-backup`), sets `is_simulated = true`, and displays a prominent banner in the UI and `/api/status`.
- Simulated mode never claims to be real AWS/Floci; starting Floci on port `4566` and restarting the backend switches automatically to `FLOCI_S3` mode.

## 3. Disaster Recovery Workflow & Metrics

- **RTO (Recovery Time Objective)**: Measured directly using `time.perf_counter()` around the restoration of snapshot objects from `disaster-backup` back into `disaster-primary`.
- **RPO (Recovery Point Objective)**: Measured as the elapsed time between the last successful backup and the primary failure timestamp, paired with the exact count and list of **missing records** created after the last backup.

## 4. Captured Interface Screenshots

- Normal Condition (7 active records, 5 backed up): `docs/screenshots/normal_condition.png`
- Failure Condition (Primary `FAILED`, write operations disabled): `docs/screenshots/failure_condition.png`
- Restored Condition (5 recovered, 2 missing records, RTO/RPO charts): `docs/screenshots/restored_condition.png`
