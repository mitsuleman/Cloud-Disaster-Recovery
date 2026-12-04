import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, BarChart3, Clock, History } from 'lucide-react';

export default function AnalyticsSection({ analytics }) {
  const overview = analytics?.overview || {};
  const comparisonData = analytics?.records_comparison || [];
  const recoveryHistory = analytics?.recovery_history || [];
  const backupChartData = (analytics?.backup_history_chart || []).map((b) => ({
    name: b.backup_id,
    records: b.record_count,
    status: b.status,
  }));
  const logs = analytics?.operation_logs || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Data Loss Statistics Summary */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <Activity size={18} color="#2563eb" />
            <div>
              <h2 className="card-title">Data Loss &amp; Resilience Statistics (RTO / RPO)</h2>
              <p className="card-subtitle">
                Live comparison computed directly from backend storage state and recovery metrics
              </p>
            </div>
          </div>
        </div>
        <div className="card-body">
          <div className="metric-mini-grid" style={{ marginTop: 0 }}>
            <div className="metric-mini">
              <div className="metric-mini-label">Total Original Records</div>
              <div className="metric-mini-value">{overview.total_original_records ?? 0}</div>
            </div>
            <div className="metric-mini">
              <div className="metric-mini-label">Backed-Up Records</div>
              <div className="metric-mini-value" style={{ color: '#2563eb' }}>
                {overview.backed_up_records ?? 0}
              </div>
            </div>
            <div className="metric-mini">
              <div className="metric-mini-label">Recovered Records</div>
              <div className="metric-mini-value" style={{ color: '#16a34a' }}>
                {overview.recovered_records ?? 0}
              </div>
            </div>
            <div className="metric-mini">
              <div className="metric-mini-label">Missing Records</div>
              <div className="metric-mini-value" style={{ color: '#dc2626' }}>
                {overview.missing_records ?? 0}
              </div>
            </div>
            <div className="metric-mini">
              <div className="metric-mini-label">Data Loss %</div>
              <div className="metric-mini-value" style={{ color: '#dc2626' }}>
                {overview.data_loss_percentage ?? 0}%
              </div>
            </div>
            <div className="metric-mini">
              <div className="metric-mini-label">Last RTO / RPO</div>
              <div className="metric-mini-value" style={{ fontSize: 15 }}>
                {overview.last_rto_seconds ?? 0}s / {overview.last_rpo_seconds ?? 0}s
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Graphs Grid */}
      <div className="equal-grid">
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <BarChart3 size={18} color="#2563eb" />
              <div>
                <h2 className="card-title">Total Records vs. Backed-Up Records</h2>
                <p className="card-subtitle">Distribution across original, primary, backup &amp; lost</p>
              </div>
            </div>
          </div>
          <div className="card-body">
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Records" fill="#2563eb" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <Clock size={18} color="#2563eb" />
              <div>
                <h2 className="card-title">Recovery Time Graph (RTO &amp; RPO Seconds)</h2>
                <p className="card-subtitle">Measured recovery duration and data-loss window per run</p>
              </div>
            </div>
          </div>
          <div className="card-body">
            {recoveryHistory.length === 0 ? (
              <div className="empty-state">
                Run at least one recovery cycle to plot measured RTO and RPO timings.
              </div>
            ) : (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={recoveryHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="run" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="recovery_time_seconds"
                      name="RTO (s)"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="rpo_seconds"
                      name="RPO (s)"
                      stroke="#d97706"
                      strokeWidth={2.5}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="equal-grid">
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <History size={18} color="#2563eb" />
              <div>
                <h2 className="card-title">Backup History Visualization</h2>
                <p className="card-subtitle">Record counts captured across snapshot runs</p>
              </div>
            </div>
          </div>
          <div className="card-body">
            {backupChartData.length === 0 ? (
              <div className="empty-state">Create backups to visualize snapshot growth over time.</div>
            ) : (
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={backupChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="records" name="Backed-Up Records" fill="#16a34a" radius={[5, 5, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <Activity size={18} color="#2563eb" />
              <div>
                <h2 className="card-title">Operation &amp; Error Audit Log</h2>
                <p className="card-subtitle">Chronological cloud storage &amp; DR activity stream</p>
              </div>
            </div>
          </div>
          <div className="card-body">
            <div className="table-wrap" style={{ maxHeight: 250, overflowY: 'auto' }}>
              {logs.length === 0 ? (
                <div className="empty-state">No operations recorded yet.</div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Event</th>
                      <th>Status</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.slice(0, 15).map((log, idx) => (
                      <tr key={`${log.timestamp}-${idx}`}>
                        <td className="mono" style={{ whiteSpace: 'nowrap', color: '#64748b' }}>
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {log.event_type}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              log.status === 'SUCCESS'
                                ? 'badge-healthy'
                                : log.status === 'ERROR' || log.status === 'CRITICAL'
                                ? 'badge-failed'
                                : log.status === 'WARNING'
                                ? 'badge-warning'
                                : 'badge-neutral'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td>{log.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
