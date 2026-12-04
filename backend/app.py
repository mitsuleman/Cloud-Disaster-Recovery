"""
Flask REST API Server for the Cloud Disaster Recovery System.

Exposes endpoints for:
- Primary storage record operations (/api/records)
- Backup snapshot creation & history (/api/backup, /api/backups)
- Failure simulation & disaster recovery (/api/failure, /api/restore)
- Live status, analytics, and system reset (/api/status, /api/analytics, /api/reset)
"""

import os
from typing import Optional

from flask import Flask, jsonify, request
from flask_cors import CORS

from recovery import DisasterRecoveryError, DisasterRecoveryManager
from storage import StorageBackend


def create_app(storage_backend: Optional[StorageBackend] = None) -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__)
    CORS(app)

    storage = storage_backend or StorageBackend()
    manager = DisasterRecoveryManager(storage)

    @app.errorhandler(DisasterRecoveryError)
    def handle_dr_error(err: DisasterRecoveryError):
        return jsonify({"error": err.message, "status_code": err.status_code}), err.status_code

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({"ok": True, "service": "cloud-disaster-recovery-api"}), 200

    @app.route("/api/records", methods=["POST"])
    def create_record():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Invalid JSON request body."}), 400

        record = manager.create_record(
            name=payload.get("name"),
            content=payload.get("content"),
            record_id=payload.get("id"),
        )
        return jsonify({"message": "Record created successfully.", "record": record}), 201

    @app.route("/api/records", methods=["GET"])
    def get_records():
        records = manager.list_records()
        return jsonify({"records": records, "count": len(records)}), 200

    @app.route("/api/backup", methods=["POST"])
    def create_backup():
        payload = request.get_json(silent=True) or {}
        simulate_failure = bool(payload.get("simulate_failure", False))
        backup = manager.create_backup(simulate_failure=simulate_failure)
        return jsonify({"message": "Backup created successfully.", "backup": backup}), 201

    @app.route("/api/backups", methods=["GET"])
    def get_backups():
        backups = manager.list_backups()
        return jsonify({"backups": backups, "count": len(backups)}), 200

    @app.route("/api/failure", methods=["POST"])
    def simulate_failure():
        result = manager.simulate_failure()
        return jsonify(result), 200

    @app.route("/api/restore", methods=["POST"])
    def restore_from_backup():
        summary = manager.restore_from_backup()
        return jsonify({"message": "Disaster recovery completed.", "recovery": summary}), 200

    @app.route("/api/status", methods=["GET"])
    def get_status():
        return jsonify(manager.get_status()), 200

    @app.route("/api/analytics", methods=["GET"])
    def get_analytics():
        return jsonify(manager.get_analytics()), 200

    @app.route("/api/reset", methods=["POST"])
    def reset_system():
        result = manager.reset_system()
        return jsonify(result), 200

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5001"))
    print(f"Starting Cloud Disaster Recovery API on http://127.0.0.1:{port}")
    app.run(host="127.0.0.1", port=port, debug=False)
