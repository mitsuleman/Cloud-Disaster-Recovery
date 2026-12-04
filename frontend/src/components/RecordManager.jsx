import React, { useState } from 'react';
import { Database, Lock, PlusCircle } from 'lucide-react';

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

export default function RecordManager({ records, primaryStatus, busy, onAddRecord }) {
  const [recordId, setRecordId] = useState('');
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const isFailed = primaryStatus === 'FAILED';

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      name,
      content,
    };
    if (recordId.trim()) {
      payload.id = recordId.trim();
    }
    const ok = await onAddRecord(payload);
    if (ok) {
      setRecordId('');
      setName('');
      setContent('');
    }
  };

  return (
    <section className="card">
      <div className="card-header">
        <div className="card-title-group">
          <Database size={18} color="#2563eb" />
          <div>
            <h2 className="card-title">Primary Storage — Record Management</h2>
            <p className="card-subtitle">
              Bucket: <span className="mono">disaster-primary</span> • Create and inspect active records
            </p>
          </div>
        </div>
        <span className={`badge ${isFailed ? 'badge-failed' : 'badge-neutral'}`}>
          {isFailed ? 'WRITE DISABLED (FAILED)' : `${records.length} Active Record(s)`}
        </span>
      </div>

      <div className="card-body">
        {isFailed && (
          <div className="alert alert-error" style={{ marginBottom: 16 }}>
            <div className="alert-content">
              <Lock size={17} style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <strong>Primary Storage Offline:</strong> Normal primary-storage operations are disabled while
                <span className="mono"> disaster-primary</span> is in <strong>FAILED</strong> state. Run Disaster Recovery to restore operations.
              </div>
            </div>
          </div>
        )}

        <form className="form-row" onSubmit={handleSubmit}>
          <div className="field-group">
            <label htmlFor="rec-id">Record ID (Optional)</label>
            <input
              id="rec-id"
              className="input mono"
              type="text"
              placeholder="Auto (REC-001)"
              value={recordId}
              onChange={(e) => setRecordId(e.target.value)}
              disabled={isFailed || busy}
            />
          </div>

          <div className="field-group">
            <label htmlFor="rec-name">Record Name</label>
            <input
              id="rec-name"
              className="input"
              type="text"
              placeholder="e.g., Customer Dataset v1"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isFailed || busy}
            />
          </div>

          <div className="field-group">
            <label htmlFor="rec-content">Record Content</label>
            <input
              id="rec-content"
              className="input"
              type="text"
              placeholder="e.g., synthetic_records=1000, region=us-east-1"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              disabled={isFailed || busy}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={isFailed || busy}>
            <PlusCircle size={16} />
            <span>Add Record</span>
          </button>
        </form>

        <div className="table-wrap">
          {isFailed ? (
            <div className="empty-state">
              Primary storage is unreachable. Records cannot be listed until primary storage is restored.
            </div>
          ) : records.length === 0 ? (
            <div className="empty-state">
              No records in <span className="mono">disaster-primary</span> yet. Add records above to begin.
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Record ID</th>
                  <th>Record Name</th>
                  <th>Content</th>
                  <th>Checksum (SHA-256)</th>
                  <th>Creation Time</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => (
                  <tr key={rec.id}>
                    <td className="mono" style={{ fontWeight: 700, color: '#1d4ed8' }}>
                      {rec.id}
                    </td>
                    <td style={{ fontWeight: 600 }}>{rec.name}</td>
                    <td>{rec.content}</td>
                    <td className="mono" style={{ color: '#64748b' }}>
                      {rec.checksum ? `${rec.checksum.slice(0, 12)}...` : '—'}
                    </td>
                    <td style={{ color: '#475569', whiteSpace: 'nowrap' }}>
                      {formatDateTime(rec.created_at)}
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
