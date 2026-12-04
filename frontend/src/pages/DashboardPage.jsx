import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import AnalyticsSection from '../components/AnalyticsSection';
import BackupManager from '../components/BackupManager';
import ConfirmModal from '../components/ConfirmModal';
import OverviewCards from '../components/OverviewCards';
import RecordManager from '../components/RecordManager';
import RecoveryConsole from '../components/RecoveryConsole';
import Sidebar from '../components/Sidebar';
import TopBar from '../components/TopBar';
import { drApi } from '../services/api';

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [status, setStatus] = useState(null);
  const [records, setRecords] = useState([]);
  const [backups, setBackups] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState(0);

  const [banner, setBanner] = useState(null); // { type: 'error' | 'success', text: string }
  const [confirmAction, setConfirmAction] = useState(null); // 'failure' | 'reset' | null

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, backupsRes, analyticsRes] = await Promise.all([
        drApi.getStatus(),
        drApi.getBackups(),
        drApi.getAnalytics(),
      ]);
      setStatus(statusRes);
      setBackups(backupsRes.backups || []);
      setAnalytics(analyticsRes);

      if (statusRes.primary_status === 'FAILED') {
        setRecords([]);
      } else {
        const recordsRes = await drApi.getRecords();
        setRecords(recordsRes.records || []);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const handleAddRecord = async (payload) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await drApi.createRecord(payload);
      setBanner({
        type: 'success',
        text: `Record ${res.record.id} ('${res.record.name}') saved to disaster-primary.`,
      });
      await refreshAll();
      return true;
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBackup = async (simulateFailure = false) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await drApi.createBackup(simulateFailure);
      setBanner({
        type: 'success',
        text: `Backup ${res.backup.backup_id} completed (${res.backup.record_count} record(s) replicated to disaster-backup).`,
      });
      await refreshAll();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
      await refreshAll();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmFailure = async () => {
    setConfirmAction(null);
    setBusy(true);
    setRestoreProgress(0);
    setBanner(null);
    try {
      const res = await drApi.simulateFailure();
      setBanner({
        type: 'error',
        text: res.message,
      });
      await refreshAll();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    setRestoreProgress(25);
    setBanner(null);

    const progressTimer = setInterval(() => {
      setRestoreProgress((prev) => (prev < 85 ? prev + 20 : prev));
    }, 120);

    try {
      const res = await drApi.restoreFromBackup();
      clearInterval(progressTimer);
      setRestoreProgress(100);
      setBanner({
        type: res.recovery.missing_records_count > 0 ? 'warning' : 'success',
        text: res.recovery.explanation,
      });
      await refreshAll();
    } catch (err) {
      clearInterval(progressTimer);
      setRestoreProgress(0);
      setBanner({ type: 'error', text: err.message });
      await refreshAll();
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmReset = async () => {
    setConfirmAction(null);
    setBusy(true);
    setRestoreProgress(0);
    setBanner(null);
    try {
      await drApi.resetSystem();
      setBanner({
        type: 'success',
        text: 'Primary storage, backup storage, and recovery metrics have been reset.',
      });
      await refreshAll();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app-shell">
      <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} status={status} />

      <div className="main-area">
        <TopBar
          status={status}
          loading={loading || busy || restoring}
          onRefresh={refreshAll}
          onRequestReset={() => setConfirmAction('reset')}
        />

        <main className="content-body">
          {status?.is_simulated && (
            <div className="alert alert-info">
              <div className="alert-content">
                <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Clearly Labelled Local Storage Simulation:</strong>{' '}
                  {status.limitation_notice}
                </div>
              </div>
            </div>
          )}

          {banner && (
            <div
              className={`alert ${
                banner.type === 'error'
                  ? 'alert-error'
                  : banner.type === 'warning'
                  ? 'alert-warning'
                  : 'alert-success'
              }`}
              role="status"
            >
              <div className="alert-content">
                {banner.type === 'error' ? (
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <span>{banner.text}</span>
              </div>
              <button
                type="button"
                className="alert-close"
                aria-label="Dismiss notification"
                onClick={() => setBanner(null)}
              >
                <X size={16} />
              </button>
            </div>
          )}

          <OverviewCards status={status} />

          {(activeTab === 'overview' || activeTab === 'recovery') && (
            <RecoveryConsole
              status={status}
              restoring={restoring}
              restoreProgress={restoreProgress}
              busy={busy}
              onRequestFailure={() => setConfirmAction('failure')}
              onRestore={handleRestore}
            />
          )}

          {(activeTab === 'overview' || activeTab === 'records') && (
            <RecordManager
              records={records}
              primaryStatus={status?.primary_status}
              busy={busy}
              onAddRecord={handleAddRecord}
            />
          )}

          {(activeTab === 'overview' || activeTab === 'backups') && (
            <BackupManager
              backups={backups}
              primaryStatus={status?.primary_status}
              busy={busy}
              onCreateBackup={handleCreateBackup}
            />
          )}

          {(activeTab === 'overview' || activeTab === 'analytics') && (
            <AnalyticsSection analytics={analytics} />
          )}
        </main>
      </div>

      <ConfirmModal
        open={confirmAction === 'failure'}
        title="Confirm Primary Storage Failure Simulation"
        description="This will clear active objects from disaster-primary and mark primary storage as FAILED. Unbacked-up records created after the last backup will be lost when restoring. Continue?"
        confirmLabel="Simulate Failure"
        confirmVariant="btn-danger"
        onConfirm={handleConfirmFailure}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmModal
        open={confirmAction === 'reset'}
        title="Reset Demo Environment"
        description="This will clear all records in disaster-primary, all backups in disaster-backup, and reset RTO/RPO analytics so you can run a fresh demonstration. Continue?"
        confirmLabel="Reset All Data"
        confirmVariant="btn-danger"
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
