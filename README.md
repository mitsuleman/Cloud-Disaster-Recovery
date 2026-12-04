# Cloud Disaster Recovery System (CloudGuard DR)

An interactive **Cloud Disaster Recovery System** built for the **B.Tech CSE (AI & ML) Cloud Computing Implementation Activity**. It demonstrates primary cloud storage management, snapshot backup replication, controlled failure simulation, disaster recovery with real-time **RTO** and **RPO** measurement, missing-record data loss analysis, and interactive Recharts analytics.

---

## Project Structure

```text
cloud-disaster-recovery/
├── frontend/
│   ├── src/
│   │   ├── components/       # Sidebar, TopBar, OverviewCards, RecordManager, BackupManager, RecoveryConsole, AnalyticsSection, ConfirmModal
│   │   ├── pages/            # DashboardPage.jsx
│   │   ├── services/         # api.js (Flask REST client)
│   │   └── styles/           # dashboard.css
│   └── package.json
├── backend/
│   ├── app.py                # Flask REST API server
│   ├── storage.py            # Floci S3 (boto3) + labelled Local Simulation fallback
│   ├── recovery.py           # Backup, failure simulation, restore & RTO/RPO engine
│   └── requirements.txt
├── tests/
│   ├── test_recovery.py      # Automated pytest suite (Tests 1–8)
│   └── test_results.csv      # Expected vs Actual test results
├── docs/
│   ├── architecture.md
│   ├── architecture.png
│   └── screenshots/
│       ├── normal_condition.png
│       ├── failure_condition.png
│       └── restored_condition.png
└── README.md
```

---

## Prerequisites & Installation (macOS M4 / Linux)

1. **Python 3.9+** (already installed on macOS) and virtual environment:
   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

2. **Node.js (v20+ / v22+ LTS)** and frontend dependencies:
   ```bash
   # If using user-local Node.js installed at ~/.local/node:
   export PATH="$HOME/.local/node/bin:$PATH"

   cd frontend
   npm install
   ```

3. **Floci Local AWS S3 Emulator (Optional / Recommended when Docker is available)**:
   ```bash
   # Using Docker:
   docker run --rm -p 4566:4566 floci/floci:latest
   ```
   > **Note on Local Simulation Fallback:** On Apple Silicon (M4) systems without Docker Desktop, Rosetta 2 (for `floci-aws-darwin-amd64`), or Java 25+, Floci cannot run locally. When `http://localhost:4566` is unreachable, the backend automatically switches to a **clearly labelled Local Storage Simulation** (`backend/data/local_buckets/disaster-primary` and `disaster-backup`) and displays a transparent notice in both `/api/status` and the UI banner.

---

## Running the Application

### 1. Start the Flask Backend (Port 5001)
```bash
cd backend
source .venv/bin/activate
python app.py
```
The API server starts at `http://127.0.0.1:5001`.

### 2. Start the React Frontend (Port 5173)
Open a second terminal:
```bash
export PATH="$HOME/.local/node/bin:$PATH"
cd frontend
npm run dev
```
Open `http://127.0.0.1:5173/` in your browser.

---

## Running Automated Tests

```bash
cd /Users/mahinpathan/cloud-disaster-recovery
backend/.venv/bin/pytest -v tests/test_recovery.py
```
Test outcomes (Tests 1–8) are automatically exported to `tests/test_results.csv`.

---

## Live Demonstration Workflow (7-Record DR Scenario)

1. **Create 5 sample records** using the *Primary Storage — Record Management* form (`REC-001` to `REC-005`).
2. Click **Create Backup** to snapshot all 5 records into `disaster-backup` (`BKP-001`).
3. **Create 2 additional records** after the backup (`REC-006`, `REC-007`), bringing total active records to **7**.
4. Click **Simulate Primary Failure** and confirm. `disaster-primary` becomes `FAILED`, an alert banner appears, and normal write/backup controls are disabled.
5. Click **Restore From Backup**. The backend restores `BKP-001` into `disaster-primary` and reports:
   - **Original records:** `7`
   - **Backup records:** `5`
   - **Recovered records:** `5`
   - **Missing records:** `2` (`REC-006`, `REC-007` — lost because they were created after the last backup)
   - **Primary storage:** `RESTORED`
   - **RTO & RPO:** Actual measured recovery duration and data-loss window in seconds.
