"""
Automated Test Suite for the Cloud Disaster Recovery System.

Covers all 7 required Disaster Recovery tests plus API error handling,
and writes structured expected-vs-actual results to tests/test_results.csv.
"""

import csv
from datetime import datetime, timezone
from pathlib import Path
import sys

import pytest

# Allow importing backend modules directly
ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app
from storage import StorageBackend

RESULTS_CSV = Path(__file__).resolve().parent / "test_results.csv"
_RECORDED_RESULTS = []


def record_case(test_id: str, test_name: str, expected: str, actual: str, passed: bool) -> None:
    _RECORDED_RESULTS.append(
        {
            "test_id": test_id,
            "test_name": test_name,
            "expected_result": expected,
            "actual_result": actual,
            "status": "PASS" if passed else "FAIL",
            "executed_at": datetime.now(timezone.utc).isoformat(),
        }
    )


@pytest.fixture(scope="module", autouse=True)
def write_csv_report():
    _RECORDED_RESULTS.clear()
    yield
    with RESULTS_CSV.open("w", newline="", encoding="utf-8") as fh:
        fieldnames = [
            "test_id",
            "test_name",
            "expected_result",
            "actual_result",
            "status",
            "executed_at",
        ]
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(_RECORDED_RESULTS)


@pytest.fixture
def client(tmp_path):
    storage = StorageBackend(base_dir=tmp_path, force_local_simulation=True)
    flask_app = create_app(storage_backend=storage)
    flask_app.config["TESTING"] = True
    return flask_app.test_client()


def test_complete_disaster_recovery_workflow(client):
    """
    Executes Tests 1 through 6 sequentially against the Flask REST API:
    5 records -> backup -> 2 additional records -> failure -> restore -> verify 5 recovered, 2 missing.
    """
    # Test 1: Create 5 sample records and verify they appear in primary storage
    sample_records_initial = [
        {"name": "Student_Profile_01", "content": "dept=CSE_AIML, sem=6, batch=A"},
        {"name": "Model_Weights_v1", "content": "model=isolation_forest, acc=0.94"},
        {"name": "Dataset_Shard_01", "content": "rows=5000, format=parquet"},
        {"name": "Sensor_Telemetry_01", "content": "temp=34.2C, humidity=61%"},
        {"name": "Inference_Config", "content": "threshold=0.82, region=us-east-1"},
    ]
    for rec in sample_records_initial:
        res = client.post("/api/records", json=rec)
        assert res.status_code == 201

    list_res = client.get("/api/records")
    assert list_res.status_code == 200
    primary_records = list_res.get_json()["records"]
    passed_1 = len(primary_records) == 5
    record_case(
        "Test 1",
        "Create records and verify in primary storage",
        "5 records stored and retrieved from disaster-primary",
        f"{len(primary_records)} records retrieved from disaster-primary",
        passed_1,
    )
    assert passed_1

    # Test 2: Create a backup and verify all 5 records are stored in the backup
    bkp_res = client.post("/api/backup", json={})
    assert bkp_res.status_code == 201
    bkp_data = bkp_res.get_json()["backup"]
    backups_res = client.get("/api/backups")
    assert backups_res.status_code == 200
    backups = backups_res.get_json()["backups"]
    passed_2 = (
        bkp_data["status"] == "SUCCESS"
        and bkp_data["record_count"] == 5
        and len(backups) == 1
        and len(backups[0]["records"]) == 5
    )
    record_case(
        "Test 2",
        "Create backup and verify all records in backup",
        "1 backup (SUCCESS) containing 5 records in disaster-backup",
        f"Backup {bkp_data['backup_id']} ({bkp_data['status']}) with {bkp_data['record_count']} records",
        passed_2,
    )
    assert passed_2

    # Test 3: Create 2 additional records after backup
    post_backup_records = [
        {"name": "Unbacked_Transaction_06", "content": "tx_id=TX-9006, status=committed"},
        {"name": "Unbacked_Telemetry_07", "content": "gpu_util=89%, epoch=42"},
    ]
    for rec in post_backup_records:
        res = client.post("/api/records", json=rec)
        assert res.status_code == 201

    list_after_res = client.get("/api/records")
    total_before_failure = list_after_res.get_json()["count"]
    passed_3 = total_before_failure == 7
    record_case(
        "Test 3",
        "Create additional records after backup",
        "7 total records in primary storage before failure",
        f"{total_before_failure} total records in primary storage",
        passed_3,
    )
    assert passed_3

    # Test 4: Simulate primary storage failure and verify FAILED status
    fail_res = client.post("/api/failure")
    assert fail_res.status_code == 200
    status_res = client.get("/api/status").get_json()
    write_blocked_res = client.post(
        "/api/records", json={"name": "Blocked", "content": "should fail"}
    )
    passed_4 = (
        status_res["primary_status"] == "FAILED"
        and status_res["total_records"] == 0
        and write_blocked_res.status_code == 503
    )
    record_case(
        "Test 4",
        "Simulate primary storage failure and verify FAILED status",
        "primary_status=FAILED, primary reads/writes blocked (HTTP 503)",
        f"primary_status={status_res['primary_status']}, write_http={write_blocked_res.status_code}",
        passed_4,
    )
    assert passed_4

    # Test 5: Restore from backup and verify recovered records
    restore_res = client.post("/api/restore")
    assert restore_res.status_code == 200
    recovery = restore_res.get_json()["recovery"]
    restored_list = client.get("/api/records").get_json()["records"]
    passed_5 = (
        recovery["primary_status"] == "RESTORED"
        and recovery["original_records_count"] == 7
        and recovery["backup_records_count"] == 5
        and recovery["recovered_records_count"] == 5
        and len(restored_list) == 5
        and recovery["rto_seconds"] > 0
    )
    record_case(
        "Test 5",
        "Restore from backup and verify recovered records",
        "Primary RESTORED with 5 recovered records and measured RTO > 0s",
        f"Status={recovery['primary_status']}, recovered={recovery['recovered_records_count']}, RTO={recovery['rto_seconds']}s",
        passed_5,
    )
    assert passed_5

    # Test 6: Verify records created after last backup are reported as missing
    missing_names = [r["name"] for r in recovery["missing_records"]]
    passed_6 = (
        recovery["missing_records_count"] == 2
        and "Unbacked_Transaction_06" in missing_names
        and "Unbacked_Telemetry_07" in missing_names
    )
    record_case(
        "Test 6",
        "Verify post-backup records reported as missing",
        "missing_records_count=2 (Unbacked_Transaction_06, Unbacked_Telemetry_07)",
        f"missing_records_count={recovery['missing_records_count']} ({', '.join(missing_names)})",
        passed_6,
    )
    assert passed_6


def test_restore_without_backup_error_handling(client):
    """Test 7: Attempt restoration when no backup exists and verify error handling."""
    res = client.post("/api/restore")
    body = res.get_json()
    passed_7 = res.status_code == 404 and "No backup exists" in body.get("error", "")
    record_case(
        "Test 7",
        "Attempt restoration when no backup exists",
        "HTTP 404 with clear 'No backup exists' error message",
        f"HTTP {res.status_code}: {body.get('error', '')}",
        passed_7,
    )
    assert passed_7


def test_input_validation_duplicate_and_backup_failure_handling(client):
    """Additional error handling checks: invalid input, duplicate ID, backup failure."""
    # Invalid record input
    bad_res = client.post("/api/records", json={"name": "", "content": "   "})
    assert bad_res.status_code == 400

    # Duplicate record ID
    ok_res = client.post("/api/records", json={"id": "REC-100", "name": "NodeA", "content": "ok"})
    assert ok_res.status_code == 201
    dup_res = client.post("/api/records", json={"id": "REC-100", "name": "NodeA2", "content": "dup"})
    assert dup_res.status_code == 409

    # Backup creation failure simulation
    fail_bkp = client.post("/api/backup", json={"simulate_failure": True})
    assert fail_bkp.status_code == 500
    backups = client.get("/api/backups").get_json()["backups"]
    assert backups[0]["status"] == "FAILED"

    passed_err = True
    record_case(
        "Test 8",
        "Error handling (invalid input, duplicate ID, backup failure)",
        "HTTP 400 invalid input, HTTP 409 duplicate ID, HTTP 500 backup failure",
        f"HTTP {bad_res.status_code}, HTTP {dup_res.status_code}, HTTP {fail_bkp.status_code}",
        passed_err,
    )
