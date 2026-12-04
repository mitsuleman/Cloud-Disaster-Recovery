import React from 'react';
import {
  Activity,
  BarChart3,
  Cloud,
  Database,
  HardDriveDownload,
  LayoutDashboard,
  ShieldAlert,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Operations Console', icon: LayoutDashboard },
  { id: 'records', label: 'Primary Storage', icon: Database },
  { id: 'backups', label: 'Backup Vault', icon: HardDriveDownload },
  { id: 'recovery', label: 'Failure & Recovery', icon: ShieldAlert },
  { id: 'analytics', label: 'Analytics & Logs', icon: BarChart3 },
];

export default function Sidebar({ activeTab, onSelectTab, status }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon">
          <Cloud size={20} />
        </div>
        <div>
          <div className="brand-title">CloudGuard DR</div>
          <div className="brand-subtitle">AWS S3 Disaster Recovery</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-section-label">Management</div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              <Icon size={17} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6, color: '#e2e8f0', fontWeight: 600 }}>
          <Activity size={14} />
          <span>Storage Topology</span>
        </div>
        <div>Primary: <span className="mono">{status?.buckets?.primary || 'disaster-primary'}</span></div>
        <div>Backup: <span className="mono">{status?.buckets?.backup || 'disaster-backup'}</span></div>
      </div>
    </aside>
  );
}
