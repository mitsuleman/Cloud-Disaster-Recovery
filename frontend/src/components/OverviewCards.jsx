import React from 'react';
import {
  AlertOctagon,
  Clock,
  Database,
  HardDrive,
  RefreshCcw,
  ShieldCheck,
} from 'lucide-react';

function formatTimestamp(iso) {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function OverviewCards({ status }) {
  const primaryStatus = status?.primary_status || 'UNKNOWN';
  const backupStatus = status?.backup_status || 'UNKNOWN';
  const recoveryStatus = status?.recovery_status || 'IDLE';
  const missingCount = status?.missing_records_count ?? 0;

  return (
    <section className="kpi-grid" aria-label="Dashboard Overview">
      <div className="kpi-card">
        <div className="kpi-header">
          <span>Total Active Records</span>
          <Database size={16} color="#2563eb" />
        </div>
        <div className="kpi-value">{status?.total_records ?? 0}</div>
        <div className="kpi-sub">
          Original tracked: {status?.original_records_count ?? 0}
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-header">
          <span>Primary Storage Status</span>
          <HardDrive size={16} color={primaryStatus === 'FAILED' ? '#dc2626' : '#16a34a'} />
        </div>
        <div>
          <span
            className={`badge ${
              primaryStatus === 'FAILED'
                ? 'badge-failed'
                : primaryStatus === 'RESTORED'
                ? 'badge-restored'
                : 'badge-healthy'
            }`}
          >
            {primaryStatus}
          </span>
        </div>
        <div className="kpi-sub">Bucket: disaster-primary</div>
      </div>

      <div className="kpi-card">
        <div className="kpi-header">
          <span>Backup Storage Status</span>
          <ShieldCheck size={16} color="#16a34a" />
        </div>
        <div>
          <span className="badge badge-healthy">{backupStatus}</span>
        </div>
        <div className="kpi-sub">
          Snapshots count: {status?.backup_records_count ?? 0} record(s)
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-header">
          <span>Last Backup Time</span>
          <Clock size={16} color="#2563eb" />
        </div>
        <div className="kpi-value" style={{ fontSize: 19 }}>
          {formatTimestamp(status?.last_backup_time)}
        </div>
        <div className="kpi-sub">
          {status?.last_backup_id ? `Snapshot ${status.last_backup_id}` : 'No backup created yet'}
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-header">
          <span>Recovery Status</span>
          <RefreshCcw size={16} color="#2563eb" />
        </div>
        <div>
          <span
            className={`badge ${
              recoveryStatus === 'COMPLETED'
                ? 'badge-healthy'
                : recoveryStatus === 'FAILED_AWAITING_RECOVERY'
                ? 'badge-failed'
                : 'badge-neutral'
            }`}
          >
            {recoveryStatus === 'FAILED_AWAITING_RECOVERY' ? 'AWAITING RECOVERY' : recoveryStatus}
          </span>
        </div>
        <div className="kpi-sub">
          {status?.last_recovery
            ? `Last RTO: ${status.last_recovery.rto_seconds}s`
            : 'Awaiting disaster event'}
        </div>
      </div>

      <div className="kpi-card">
        <div className="kpi-header">
          <span>Missing Records Count</span>
          <AlertOctagon size={16} color={missingCount > 0 ? '#dc2626' : '#64748b'} />
        </div>
        <div className="kpi-value" style={{ color: missingCount > 0 ? '#dc2626' : '#0f172a' }}>
          {missingCount}
        </div>
        <div className="kpi-sub">
          {missingCount > 0
            ? 'Created after last backup (lost)'
            : 'No unrecovered data loss'}
        </div>
      </div>
    </section>
  );
}
