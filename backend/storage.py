"""
Storage Layer for the Cloud Disaster Recovery System.

Supports two execution modes:
1. Floci S3 Emulator Mode (via boto3 against http://localhost:4566) with two
   separate S3 buckets: `disaster-primary` and `disaster-backup`.
2. Local Storage Simulation Mode (transparent fallback when Floci is not
   running/available on the host), clearly labelled as a local simulation.
"""

import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

PRIMARY_BUCKET = os.getenv("PRIMARY_BUCKET", "disaster-primary")
BACKUP_BUCKET = os.getenv("BACKUP_BUCKET", "disaster-backup")
FLOCI_ENDPOINT_URL = os.getenv("FLOCI_ENDPOINT_URL", "http://localhost:4566")
AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID", "test")
AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY", "test")
AWS_DEFAULT_REGION = os.getenv("AWS_DEFAULT_REGION", "us-east-1")

LIMITATION_NOTICE = (
    "Floci AWS emulator could not be started/reached at "
    f"{FLOCI_ENDPOINT_URL}. Running in clearly labelled Local Storage "
    "Simulation mode using local bucket directories for 'disaster-primary' "
    "and 'disaster-backup'. Start Floci (e.g., via Docker on port 4566) and "
    "restart the backend to switch to Floci S3 emulation."
)


class StorageBackend:
    """Unified object storage interface supporting Floci S3 and local bucket simulation."""

    def __init__(
        self,
        base_dir: Optional[Path] = None,
        force_local_simulation: Optional[bool] = None,
        endpoint_url: Optional[str] = None,
    ) -> None:
        self.base_dir = Path(base_dir) if base_dir else Path(__file__).resolve().parent / "data"
        self.local_buckets_dir = self.base_dir / "local_buckets"
        self.state_file = self.base_dir / "dr_state.json"
        self.endpoint_url = endpoint_url or FLOCI_ENDPOINT_URL

        self.base_dir.mkdir(parents=True, exist_ok=True)
        self.local_buckets_dir.mkdir(parents=True, exist_ok=True)

        if force_local_simulation is None:
            force_local_simulation = os.getenv("FORCE_LOCAL_SIMULATION", "0") == "1"

        self.s3_client = None
        self.is_simulated = True
        self.storage_mode = "LOCAL_SIMULATION"
        self.connection_error: Optional[str] = None

        if not force_local_simulation:
            self._try_connect_floci()

        if self.is_simulated:
            self._init_local_buckets()

    def _try_connect_floci(self) -> None:
        """Attempt to connect to Floci S3 endpoint and initialize required buckets."""
        try:
            client = boto3.client(
                "s3",
                endpoint_url=self.endpoint_url,
                aws_access_key_id=AWS_ACCESS_KEY_ID,
                aws_secret_access_key=AWS_SECRET_ACCESS_KEY,
                region_name=AWS_DEFAULT_REGION,
                config=Config(
                    connect_timeout=1,
                    read_timeout=2,
                    retries={"max_attempts": 1},
                    s3={"addressing_style": "path"},
                ),
            )
            existing = {b["Name"] for b in client.list_buckets().get("Buckets", [])}
            for bucket in (PRIMARY_BUCKET, BACKUP_BUCKET):
                if bucket not in existing:
                    client.create_bucket(Bucket=bucket)

            self.s3_client = client
            self.is_simulated = False
            self.storage_mode = "FLOCI_S3"
            self.connection_error = None
        except (BotoCoreError, ClientError, OSError) as exc:
            self.s3_client = None
            self.is_simulated = True
            self.storage_mode = "LOCAL_SIMULATION"
            self.connection_error = str(exc)

    def _init_local_buckets(self) -> None:
        """Create local directories representing disaster-primary and disaster-backup buckets."""
        for bucket in (PRIMARY_BUCKET, BACKUP_BUCKET):
            (self.local_buckets_dir / bucket / "records").mkdir(parents=True, exist_ok=True)
            (self.local_buckets_dir / bucket / "backups").mkdir(parents=True, exist_ok=True)

    def _local_object_path(self, bucket: str, key: str) -> Path:
        safe_key = key.lstrip("/")
        path = self.local_buckets_dir / bucket / safe_key
        path.parent.mkdir(parents=True, exist_ok=True)
        return path

    def put_json(self, bucket: str, key: str, payload: Dict[str, Any]) -> None:
        """Store a JSON object in the specified bucket."""
        encoded = json.dumps(payload, indent=2)
        if not self.is_simulated and self.s3_client is not None:
            self.s3_client.put_object(
                Bucket=bucket,
                Key=key,
                Body=encoded.encode("utf-8"),
                ContentType="application/json",
            )
            return

        path = self._local_object_path(bucket, key)
        path.write_text(encoded, encoding="utf-8")

    def get_json(self, bucket: str, key: str) -> Optional[Dict[str, Any]]:
        """Retrieve and parse a JSON object from the specified bucket."""
        if not self.is_simulated and self.s3_client is not None:
            try:
                response = self.s3_client.get_object(Bucket=bucket, Key=key)
                body = response["Body"].read().decode("utf-8")
                return json.loads(body)
            except ClientError as exc:
                code = exc.response.get("Error", {}).get("Code", "")
                if code in ("NoSuchKey", "404"):
                    return None
                raise

        path = self._local_object_path(bucket, key)
        if not path.exists():
            return None
        return json.loads(path.read_text(encoding="utf-8"))

    def list_keys(self, bucket: str, prefix: str = "") -> List[str]:
        """List all object keys under a prefix inside the specified bucket."""
        if not self.is_simulated and self.s3_client is not None:
            paginator = self.s3_client.get_paginator("list_objects_v2")
            keys: List[str] = []
            for page in paginator.paginate(Bucket=bucket, Prefix=prefix):
                for obj in page.get("Contents", []):
                    keys.append(obj["Key"])
            return sorted(keys)

        bucket_root = self.local_buckets_dir / bucket
        if not bucket_root.exists():
            return []
        keys = []
        for file_path in bucket_root.rglob("*.json"):
            rel_key = file_path.relative_to(bucket_root).as_posix()
            if rel_key.startswith(prefix):
                keys.append(rel_key)
        return sorted(keys)

    def delete_key(self, bucket: str, key: str) -> None:
        """Delete a single object from the specified bucket."""
        if not self.is_simulated and self.s3_client is not None:
            self.s3_client.delete_object(Bucket=bucket, Key=key)
            return

        path = self._local_object_path(bucket, key)
        if path.exists():
            path.unlink()

    def clear_bucket(self, bucket: str, prefix: str = "") -> int:
        """Delete all objects matching prefix from the specified bucket."""
        keys = self.list_keys(bucket, prefix=prefix)
        for key in keys:
            self.delete_key(bucket, key)
        return len(keys)

    def load_state(self, default_state: Dict[str, Any]) -> Dict[str, Any]:
        """Load persisted disaster recovery metadata state from disk."""
        if not self.state_file.exists():
            self.save_state(default_state)
            return json.loads(json.dumps(default_state))
        return json.loads(self.state_file.read_text(encoding="utf-8"))

    def save_state(self, state: Dict[str, Any]) -> None:
        """Persist disaster recovery metadata state to disk."""
        self.state_file.write_text(json.dumps(state, indent=2), encoding="utf-8")

    def get_mode_info(self) -> Dict[str, Any]:
        """Return explicit metadata about whether Floci S3 or local simulation is active."""
        return {
            "storage_mode": self.storage_mode,
            "is_simulated": self.is_simulated,
            "storage_mode_label": (
                "Local Storage Simulation (Floci Unavailable)"
                if self.is_simulated
                else "Floci AWS S3 Emulator"
            ),
            "endpoint_url": self.endpoint_url if not self.is_simulated else "local://filesystem",
            "buckets": {
                "primary": PRIMARY_BUCKET,
                "backup": BACKUP_BUCKET,
            },
            "limitation_notice": LIMITATION_NOTICE if self.is_simulated else None,
        }
