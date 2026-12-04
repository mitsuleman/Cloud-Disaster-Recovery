import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';

export default function RecoveryConsole({
  status,
  restoring,
  restoreProgress,
  busy,
  onRequestFailure,
  onRestore,
}) {
  const isFailed = status?.primary_status === 'FAILED';
  const lastRecovery = status?.last_recovery;

  return (
    <section className="card">
      <div className="card-header">
        <div className="card-title-group">
          <ShieldAlert size={18} color={isFailed ? '#dc2626' : '#2563eb'} />
          <div>
            <h2 className="card-title">Failure Simulation &amp; Disaster Recovery</h2>
            <p className="card-subtitle">
              Controlled outage injection, failover restoration, and RTO / RPO evaluation
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onRequestFailure}
            disabled={isFailed || busy || restoring}
          >
            <Flame size={16} />
            <span>Simulate Primary Failure</span>
          </button>

          <button
            type="button"
            className="btn btn-success"
            onClick={onRestore}
            disabled={busy || restoring}
          >
            <RotateCcw size={16} />
            <span>{restoring ? 'Restoring...' : 'Restore From Backup'}</span>
          </button>
        </div>
      </div>

      <div className="card-body">
        {isFailed && (
          <div className="alert alert-error" style={{ marginBottom: 14 }}>
            <div className="alert-content">
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>ALERT — Primary Storage FAILED!</strong>{' '}
                <span className="mono">disaster-primary</span> experienced a simulated outage at{' '}
                <span className="mono">
                  {status?.failure_timestamp
                    ? new Date(status.failure_timestamp).toLocaleTimeString()
                    : 'just now'}
                </span>
                . Click <strong>Restore From Backup</strong> to recover from <span className="mono">disaster-backup</span>.
              </div>
            </div>
          </div>
        )}

        {(restoring || restoreProgress > 0) && (
          <div style={{ marginBottom: 16 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12.5,
                fontWeight: 600,
                marginBottom: 6,
                color: '#334155',
              }}
            >
              <span>
                {restoring
                  ? 'Restoring records from disaster-backup to disaster-primary...'
                  : 'Recovery Progress Complete'}
              </span>
              <span>{restoreProgress}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${restoreProgress}%` }} />
            </div>
          </div>
        )}

        {lastRecovery ? (
          <div>
            <div
              className={`alert ${
                lastRecovery.missing_records_count > 0 ? 'alert-warning' : 'alert-success'
              }`}
              style={{ marginBottom: 14 }}
            >
              <div className="alert-content">
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Recovery {lastRecovery.recovery_status}:</strong> {lastRecovery.explanation}
                </div>
              </div>
            </div>

            <div className="metric-mini-grid">
              <div className="metric-mini">
                <div className="metric-mini-label">Original Records</div>
                <div className="metric-mini-value">{lastRecovery.original_records_count}</div>
              </div>
              <div className="metric-mini">
                <div className="metric-mini-label">In Backup</div>
                <div className="metric-mini-value">{lastRecovery.backup_records_count}</div>
              </div>
              <div className="metric-mini">
                <div className="metric-mini-label">Recovered</div>
                <div className="metric-mini-value" style={{ color: '#16a34a' }}>
                  {lastRecovery.recovered_records_count}
                </div>
              </div>
              <div className="metric-mini">
                <div className="metric-mini-label">Missing (Lost)</div>
                <div
                  className="metric-mini-value"
                  style={{
                    color: lastRecovery.missing_records_count > 0 ? '#dc2626' : '#0f172a',
                  }}
                >
                  {lastRecovery.missing_records_count}
                </div>
              </div>
              <div className="metric-mini">
                <div className="metric-mini-label">Measured RTO</div>
                <div className="metric-mini-value" style={{ color: '#2563eb' }}>
                  {lastRecovery.rto_seconds}s
                </div>
              </div>
              <div className="metric-mini">
                <div className="metric-mini-label">Measured RPO</div>
                <div className="metric-mini-value" style={{ color: '#d97706' }}>
                  {lastRecovery.rpo_seconds}s
                </div>
              </div>
            </div>

            {lastRecovery.missing_records && lastRecovery.missing_records.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#991b1b',
                    marginBottom: 8,
                  }}
                >
                  Missing Records Identified (Created After Last Backup — Unrecoverable Data Loss)
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Record ID</th>
                        <th>Name</th>
                        <th>Content</th>
                        <th>Created At</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lastRecovery.missing_records.map((rec) => (
                        <tr key={rec.id}>
                          <td className="mono" style={{ color: '#dc2626', fontWeight: 700 }}>
                            {rec.id}
                          </td>
                          <td style={{ fontWeight: 600 }}>{rec.name}</td>
                          <td>{rec.content}</td>
                          <td style={{ color: '#64748b' }}>
                            {new Date(rec.created_at).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: '16px 8px' }}>
            No recovery has been executed yet. Create records, take a backup, simulate a failure, and restore to measure RTO, RPO, and missing records.
          </div>
        )}
      </div>
    </section>
  );
}
