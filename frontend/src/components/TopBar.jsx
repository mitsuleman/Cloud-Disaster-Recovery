import React from 'react';
import { RefreshCw, RotateCcw, Server, ShieldCheck, ShieldOff } from 'lucide-react';

function StatusBadge({ label, value }) {
  let badgeClass = 'badge-neutral';
  if (value === 'HEALTHY' || value === 'COMPLETED') badgeClass = 'badge-healthy';
  else if (value === 'FAILED' || value === 'FAILED_AWAITING_RECOVERY') badgeClass = 'badge-failed';
  else if (value === 'RESTORED') badgeClass = 'badge-restored';

  return (
    <span className={`badge ${badgeClass}`}>
      {value === 'FAILED' ? <ShieldOff size={13} /> : <ShieldCheck size={13} />}
      <span>{label}: {value || 'UNKNOWN'}</span>
    </span>
  );
}

export default function TopBar({ status, loading, onRefresh, onRequestReset }) {
  const isSimulated = status?.is_simulated;

  return (
    <header className="topbar">
      <div className="topbar-left">
        <h1>Cloud Disaster Recovery Console</h1>
        <p>B.Tech CSE (AI &amp; ML) — Primary Storage Protection, Failover &amp; RTO/RPO Analytics</p>
      </div>

      <div className="topbar-right">
        <span className={`badge ${isSimulated ? 'badge-warning' : 'badge-healthy'}`}>
          <Server size={13} />
          <span>{status?.storage_mode_label || 'Connecting...'}</span>
        </span>
        <StatusBadge label="Primary" value={status?.primary_status} />
        <StatusBadge label="Backup" value={status?.backup_status} />

        <button type="button" className="btn btn-secondary" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
        <button type="button" className="btn btn-secondary" onClick={onRequestReset} disabled={loading}>
          <RotateCcw size={15} />
          <span>Reset Demo</span>
        </button>
      </div>
    </header>
  );
}
