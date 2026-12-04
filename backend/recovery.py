"""
Disaster Recovery Engine for the Cloud Disaster Recovery System.

Handles:
- Primary record CRUD & validation
- Snapshot backups from disaster-primary -> disaster-backup
- Controlled primary storage failure simulation
- Restoration from latest backup with real RTO/RPO calculation
- Missing record detection and data-loss analytics
"""

from datetime import datetime, timezone
import hashlib
import time
from typing import Any, Dict, List, Optional

from storage import BACKUP_BUCKET, PRIMARY_BUCKET, StorageBackend


class DisasterRecoveryError(Exception):
    """Base exception carrying an HTTP status code for API responses."""

    status_code = 400

    def __init__(self, message: str, status_code: Optional[int] = None) -> None:
        super().__init__(message)
        self.message = message
        if status_code is not None:
            self.status_code = status_code


class ValidationError(DisasterRecoveryError):
    status_code = 400


class DuplicateRecordError(DisasterRecoveryError):
    status_code = 409


class PrimaryUnavailableError(DisasterRecoveryError):
    status_code = 503


class AlreadyFailedError(DisasterRecoveryError):
    status_code = 409


class BackupCreationError(DisasterRecoveryError):
    status_code = 500


class NoBackupAvailableError(DisasterRecoveryError):
    status_code = 404


def utc_now_iso() -> str:
    """Return an ISO-8601 UTC timestamp string."""
    return datetime.now(timezone.utc).isoformat()


def parse_iso(ts: Optional[str]) -> Optional[datetime]:
    """Parse an ISO-8601 timestamp string safely."""
    if not ts:
        return None
    return datetime.fromisoformat(ts)


def compute_checksum(content: str) -> str:
    """Compute SHA-256 hex digest for integrity verification."""
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def default_state() -> Dict[str, Any]:
    """Return clean initial disaster recovery state."""
    return {
        "primary_status": "HEALTHY",
        "backup_status": "HEALTHY",
        "recovery_status": "IDLE",
        "record_counter": 0,
        "backup_counter": 0,
        "original_records": {},
        "last_backup_id": None,
        "last_backup_time": None,
        "last_backup_count": 0,
        "failure_timestamp": None,
        "failed_backups": [],
        "last_recovery": None,
        "recovery_history": [],
        "operation_logs": [],
    }


class DisasterRecoveryManager:
    """Coordinates all primary, backup, failure, restore, and analytics operations."""

    def __init__(self, storage: StorageBackend) -> None:
        self.storage = storage
        self.state = self.storage.load_state(default_state())

    def _save(self) -> None:
        self.storage.save_state(self.state)

    def _log(self, event_type: str, status: str, message: str) -> None:
        logs = self.state.setdefault("operation_logs", [])
        logs.insert(
            0,
            {
                "timestamp": utc_now_iso(),
                "event_type": event_type,
                "status": status,
                "message": message,
            },
        )
        # Keep the 100 most recent logs for dashboard display
        self.state["operation_logs"] = logs[:100]

    def _primary_records_from_bucket(self) -> List[Dict[str, Any]]:
        keys = self.storage.list_keys(PRIMARY_BUCKET, prefix="records/")
        records: List[Dict[str, Any]] = []
        for key in keys:
            rec = self.storage.get_json(PRIMARY_BUCKET, key)
            if rec is not None:
                records.append(rec)
        records.sort(key=lambda r: (r.get("created_at", ""), r.get("id", "")))
        return records

    def _backups_from_bucket(self) -> List[Dict[str, Any]]:
        keys = self.storage.list_keys(BACKUP_BUCKET, prefix="backups/")
        backups: List[Dict[str, Any]] = []
        for key in keys:
            snap = self.storage.get_json(BACKUP_BUCKET, key)
            if snap is not None:
                backups.append(snap)
        backups.sort(key=lambda b: b.get("timestamp", ""), reverse=True)
        return backups

    def create_record(
        self,
        name: Any,
        content: Any,
        record_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Create and store a new record in disaster-primary storage."""
        if self.state["primary_status"] == "FAILED":
            self._log(
                "CREATE_RECORD",
                "ERROR",
                "Rejected record creation because primary storage is FAILED.",
            )
            self._save()
            raise PrimaryUnavailableError(
                "Primary storage is unavailable (FAILED). Normal write operations are disabled until recovery."
            )

        if not isinstance(name, str) or not name.strip():
            raise ValidationError("Invalid record input: 'name' must be a non-empty string.")
        if not isinstance(content, str) or not content.strip():
            raise ValidationError("Invalid record input: 'content' must be a non-empty string.")

        clean_name = name.strip()
        clean_content = content.strip()

        if record_id is not None:
            if not isinstance(record_id, str) or not record_id.strip():
                raise ValidationError("Invalid record input: 'id' must be a non-empty string.")
            clean_id = record_id.strip()
        else:
            self.state["record_counter"] += 1
            clean_id = f"REC-{self.state['record_counter']:03d}"
            while (
                clean_id in self.state["original_records"]
                or self.storage.get_json(PRIMARY_BUCKET, f"records/{clean_id}.json") is not None
            ):
                self.state["record_counter"] += 1
                clean_id = f"REC-{self.state['record_counter']:03d}"

        existing_in_bucket = self.storage.get_json(PRIMARY_BUCKET, f"records/{clean_id}.json")
        if existing_in_bucket is not None or clean_id in self.state["original_records"]:
            self._log("CREATE_RECORD", "ERROR", f"Duplicate record ID attempted: {clean_id}")
            self._save()
            raise DuplicateRecordError(f"Duplicate record ID: '{clean_id}' already exists.")

        record = {
            "id": clean_id,
            "name": clean_name,
            "content": clean_content,
            "created_at": utc_now_iso(),
            "checksum": compute_checksum(clean_content),
        }

        self.storage.put_json(PRIMARY_BUCKET, f"records/{clean_id}.json", record)
        self.state["original_records"][clean_id] = record
        self._log("CREATE_RECORD", "SUCCESS", f"Stored record {clean_id} ('{clean_name}') in primary storage.")
        self._save()
        return record

    def list_records(self) -> List[Dict[str, Any]]:
        """List all records currently present in disaster-primary storage."""
        if self.state["primary_status"] == "FAILED":
            raise PrimaryUnavailableError(
                "Primary storage is unavailable (FAILED). Unable to read records from primary bucket."
            )
        return self._primary_records_from_bucket()

    def create_backup(self, simulate_failure: bool = False) -> Dict[str, Any]:
        """Create a timestamped snapshot of disaster-primary into disaster-backup."""
        if self.state["primary_status"] == "FAILED":
            failed_entry = {
                "backup_id": f"BKP-FAIL-{len(self.state['failed_backups']) + 1:03d}",
                "timestamp": utc_now_iso(),
                "record_count": 0,
                "status": "FAILED",
                "error": "Primary storage is FAILED.",
                "records": [],
            }
            self.state["failed_backups"].insert(0, failed_entry)
            self._log("CREATE_BACKUP", "ERROR", "Backup creation failed: primary storage is unavailable (FAILED).")
            self._save()
            raise PrimaryUnavailableError(
                "Backup creation failed: primary storage is unavailable (FAILED)."
            )

        if simulate_failure:
            failed_entry = {
                "backup_id": f"BKP-FAIL-{len(self.state['failed_backups']) + 1:03d}",
                "timestamp": utc_now_iso(),
                "record_count": 0,
                "status": "FAILED",
                "error": "Simulated backup write error to backup bucket.",
                "records": [],
            }
            self.state["failed_backups"].insert(0, failed_entry)
            self._log("CREATE_BACKUP", "ERROR", "Backup creation failed due to simulated backup storage error.")
            self._save()
            raise BackupCreationError(
                "Backup creation failed: unable to commit snapshot to disaster-backup storage."
            )

        try:
            current_records = self._primary_records_from_bucket()
            self.state["backup_counter"] += 1
            backup_id = f"BKP-{self.state['backup_counter']:03d}"
            timestamp = utc_now_iso()

            snapshot = {
                "backup_id": backup_id,
                "timestamp": timestamp,
                "record_count": len(current_records),
                "status": "SUCCESS",
                "records": current_records,
            }

            self.storage.put_json(BACKUP_BUCKET, f"backups/{backup_id}.json", snapshot)
            self.state["last_backup_id"] = backup_id
            self.state["last_backup_time"] = timestamp
            self.state["last_backup_count"] = len(current_records)
            self.state["backup_status"] = "HEALTHY"
            self._log(
                "CREATE_BACKUP",
                "SUCCESS",
                f"Created backup {backup_id} containing {len(current_records)} record(s).",
            )
            self._save()
            return snapshot
        except Exception as exc:
            self._log("CREATE_BACKUP", "ERROR", f"Backup creation failed: {exc}")
            self._save()
            raise BackupCreationError(f"Backup creation failed: {exc}") from exc

    def list_backups(self) -> List[Dict[str, Any]]:
        """Return backup history (both successful snapshots and failed attempts), newest first."""
        successful = self._backups_from_bucket()
        failed = self.state.get("failed_backups", [])
        combined = successful + failed
        combined.sort(key=lambda b: b.get("timestamp", ""), reverse=True)
        return combined

    def simulate_failure(self) -> Dict[str, Any]:
        """Simulate catastrophic primary cloud storage failure."""
        if self.state["primary_status"] == "FAILED":
            raise AlreadyFailedError("Primary storage is already in FAILED state.")

        # Ensure original_records captures everything currently in primary before failure
        current_records = self._primary_records_from_bucket()
        for rec in current_records:
            self.state["original_records"][rec["id"]] = rec

        cleared_count = self.storage.clear_bucket(PRIMARY_BUCKET, prefix="records/")
        failure_time = utc_now_iso()

        self.state["primary_status"] = "FAILED"
        self.state["recovery_status"] = "FAILED_AWAITING_RECOVERY"
        self.state["failure_timestamp"] = failure_time
        self._log(
            "FAILURE_SIMULATION",
            "CRITICAL",
            f"Simulated primary storage failure! {cleared_count} active record(s) in disaster-primary became inaccessible.",
        )
        self._save()

        return {
            "primary_status": "FAILED",
            "recovery_status": "FAILED_AWAITING_RECOVERY",
            "failure_timestamp": failure_time,
            "lost_active_records": cleared_count,
            "total_original_records": len(self.state["original_records"]),
            "message": "Primary cloud storage has FAILED. Restore from backup storage to recover data.",
        }

    def restore_from_backup(self) -> Dict[str, Any]:
        """Restore primary storage from the latest successful backup and compute RTO/RPO."""
        successful_backups = self._backups_from_bucket()
        if not successful_backups:
            self._log(
                "DISASTER_RECOVERY",
                "ERROR",
                "Restore aborted: no backup available in disaster-backup storage.",
            )
            self._save()
            raise NoBackupAvailableError(
                "Restore failed: No backup exists in backup storage (disaster-backup)."
            )

        latest_backup = successful_backups[0]
        backup_records: List[Dict[str, Any]] = latest_backup.get("records", [])

        start_perf = time.perf_counter()

        # Clear any partial/stale objects and restore snapshot records to primary bucket
        self.storage.clear_bucket(PRIMARY_BUCKET, prefix="records/")
        for rec in backup_records:
            self.storage.put_json(PRIMARY_BUCKET, f"records/{rec['id']}.json", rec)

        restored_records = self._primary_records_from_bucket()
        elapsed_seconds = round(max(time.perf_counter() - start_perf, 0.0001), 4)

        restored_ids = {rec["id"] for rec in restored_records}
        original_map: Dict[str, Dict[str, Any]] = self.state.get("original_records", {})

        missing_records = [
            rec
            for rid, rec in sorted(original_map.items(), key=lambda item: (item[1].get("created_at", ""), item[0]))
            if rid not in restored_ids
        ]

        original_count = len(original_map) if original_map else len(restored_records)
        backup_count = len(backup_records)
        recovered_count = len(restored_records)
        missing_count = len(missing_records)
        data_loss_pct = round((missing_count / original_count) * 100, 2) if original_count > 0 else 0.0

        # Calculate RPO: elapsed seconds between last backup and failure (or latest record)
        backup_dt = parse_iso(latest_backup.get("timestamp"))
        ref_dt = parse_iso(self.state.get("failure_timestamp"))
        if ref_dt is None and original_map:
            latest_created = max(
                (r.get("created_at") for r in original_map.values() if r.get("created_at")),
                default=None,
            )
            ref_dt = parse_iso(latest_created)
        if backup_dt is not None and ref_dt is not None:
            rpo_seconds = round(max((ref_dt - backup_dt).total_seconds(), 0.0), 4)
        else:
            rpo_seconds = 0.0

        completed_at = utc_now_iso()
        recovery_summary = {
            "recovery_id": f"REC-OP-{len(self.state['recovery_history']) + 1:03d}",
            "timestamp": completed_at,
            "backup_id": latest_backup["backup_id"],
            "backup_timestamp": latest_backup["timestamp"],
            "original_records_count": original_count,
            "backup_records_count": backup_count,
            "recovered_records_count": recovered_count,
            "missing_records_count": missing_count,
            "missing_records": missing_records,
            "data_loss_percentage": data_loss_pct,
            "rto_seconds": elapsed_seconds,
            "rpo_seconds": rpo_seconds,
            "primary_status": "RESTORED",
            "recovery_status": "COMPLETED",
            "explanation": (
                f"Recovered {recovered_count} of {original_count} original record(s) from "
                f"{latest_backup['backup_id']}. {missing_count} record(s) created after the last "
                "backup could not be recovered and are reported as data loss."
                if missing_count > 0
                else f"Full recovery completed: all {recovered_count} record(s) restored with zero data loss."
            ),
        }

        self.state["primary_status"] = "RESTORED"
        self.state["recovery_status"] = "COMPLETED"
        self.state["last_recovery"] = recovery_summary
        self.state["recovery_history"].append(
            {
                "run": f"Run #{len(self.state['recovery_history']) + 1}",
                "recovery_id": recovery_summary["recovery_id"],
                "timestamp": completed_at,
                "recovery_time_seconds": elapsed_seconds,
                "rpo_seconds": rpo_seconds,
                "original_count": original_count,
                "backup_count": backup_count,
                "recovered_count": recovered_count,
                "missing_count": missing_count,
                "data_loss_percentage": data_loss_pct,
            }
        )

        self._log(
            "DISASTER_RECOVERY",
            "SUCCESS" if missing_count == 0 else "WARNING",
            recovery_summary["explanation"],
        )
        self._save()
        return recovery_summary

    def get_status(self) -> Dict[str, Any]:
        """Return live storage, backup, recovery, and mode status."""
        primary_status = self.state["primary_status"]
        current_count = 0 if primary_status == "FAILED" else len(self._primary_records_from_bucket())
        last_recovery = self.state.get("last_recovery")
        missing_count = last_recovery["missing_records_count"] if last_recovery else 0
        missing_records = last_recovery["missing_records"] if last_recovery else []

        status_payload = {
            "primary_status": primary_status,
            "backup_status": self.state["backup_status"],
            "recovery_status": self.state["recovery_status"],
            "total_records": current_count,
            "original_records_count": len(self.state.get("original_records", {})),
            "backup_records_count": self.state.get("last_backup_count", 0),
            "last_backup_id": self.state.get("last_backup_id"),
            "last_backup_time": self.state.get("last_backup_time"),
            "failure_timestamp": self.state.get("failure_timestamp"),
            "missing_records_count": missing_count,
            "missing_records": missing_records,
            "last_recovery": last_recovery,
        }
        status_payload.update(self.storage.get_mode_info())
        return status_payload

    def get_analytics(self) -> Dict[str, Any]:
        """Return real backend analytics for Recharts visualizations."""
        status = self.get_status()
        backups = self.list_backups()
        last_recovery = self.state.get("last_recovery") or {}
        original_count = status["original_records_count"]
        current_count = status["total_records"]
        backup_count = status["backup_records_count"]
        recovered_count = last_recovery.get("recovered_records_count", current_count)
        missing_count = last_recovery.get("missing_records_count", 0)
        data_loss_pct = last_recovery.get("data_loss_percentage", 0.0)

        return {
            "overview": {
                "total_original_records": original_count,
                "total_current_records": current_count,
                "backed_up_records": backup_count,
                "recovered_records": recovered_count,
                "missing_records": missing_count,
                "data_loss_percentage": data_loss_pct,
                "last_rto_seconds": last_recovery.get("rto_seconds", 0.0),
                "last_rpo_seconds": last_recovery.get("rpo_seconds", 0.0),
            },
            "records_comparison": [
                {"category": "Original", "count": original_count},
                {"category": "In Primary", "count": current_count},
                {"category": "In Latest Backup", "count": backup_count},
                {"category": "Missing (Lost)", "count": missing_count},
            ],
            "recovery_history": self.state.get("recovery_history", []),
            "backup_history_chart": [
                {
                    "backup_id": b["backup_id"],
                    "timestamp": b["timestamp"],
                    "record_count": b["record_count"],
                    "status": b["status"],
                }
                for b in reversed(backups)
            ],
            "missing_records_detail": last_recovery.get("missing_records", []),
            "operation_logs": self.state.get("operation_logs", []),
        }

    def reset_system(self) -> Dict[str, Any]:
        """Reset both primary and backup buckets and metadata state for a clean run."""
        self.storage.clear_bucket(PRIMARY_BUCKET, prefix="records/")
        self.storage.clear_bucket(BACKUP_BUCKET, prefix="backups/")
        self.state = default_state()
        self._log("SYSTEM_RESET", "INFO", "Reset primary storage, backup storage, and DR metadata.")
        self._save()
        return {"message": "System reset completed successfully.", "status": self.get_status()}
