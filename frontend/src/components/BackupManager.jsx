import React from 'react';
import { HardDriveDownload, Save } from 'lucide-react';

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export default function BackupManager({ backups, primaryStatus, busy, onCreateBackup }) {
  const isFailed = primaryStatus === 'FAILED';

  return (
    <section className="card">
      <div className="card-header">
        <div className="card-title-group">
          <HardDriveDownload size={18} color="#2563eb" />
          <div>
            <h2 className="card-title">Backup Management</h2>
            <p className="card-subtitle">
              Bucket: <span className="mono">disaster-backup</span> • Snapshot history &amp; replication
            </p>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onCreateBackup(false)}
          disabled={isFailed || busy}
        >
          <Save size={16} />
          <span>Create Backup</span>
        </button>
      </div>

      <div className="card-body">
        <div className="table-wrap">
          {backups.length === 0 ? (
            <div className="empty-state">
              No backups created yet. Click <strong>Create Backup</strong> to snapshot primary records into{' '}
              <span className="mono">disaster-backup</span>.
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Backup ID</th>
                  <th>Timestamp</th>
                  <th>Backed-Up Records</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((bkp) => (
                  <tr key={bkp.backup_id}>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {bkp.backup_id}
                    </td>
                    <td style={{ color: '#475569', whiteSpace: 'nowrap' }}>
                      {formatDateTime(bkp.timestamp)}
                    </td>
                    <td style={{ fontWeight: 600 }}>{bkp.record_count}</td>
                    <td>
                      <span
                        className={`badge ${
                          bkp.status === 'SUCCESS' ? 'badge-healthy' : 'badge-failed'
                        }`}
                      >
                        {bkp.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
