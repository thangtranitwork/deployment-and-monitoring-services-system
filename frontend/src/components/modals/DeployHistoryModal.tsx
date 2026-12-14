import React, { useState, useEffect, useCallback } from 'react';
import { X, History, RefreshCw, GitBranch, RotateCcw, Search, CheckCircle2, AlertTriangle } from 'lucide-react';

export interface DeployHistoryEntry {
  user_name: string;
  environment: string;
  branch: string;
  created_at: string;
  message: string;
  status: string;
}

interface DeployHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  serviceName: string;
  onRollbackDeploy?: (env: string, message: string, branch: string) => void;
  onRefreshService?: () => void;
}

export const DeployHistoryModal: React.FC<DeployHistoryModalProps> = ({
  isOpen,
  onClose,
  serviceName,
  onRollbackDeploy,
  onRefreshService
}) => {
  const [entries, setEntries] = useState<DeployHistoryEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [envFilter, setEnvFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchHistory = useCallback(async () => {
    if (!serviceName) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/history/${encodeURIComponent(serviceName)}`);
      if (res.ok) {
        const data = await res.json();
        setEntries(Array.isArray(data) ? data : []);
      }
    } catch {
      setNotice({ type: 'error', text: 'Failed to load deployment history.' });
    } finally {
      setLoading(false);
    }
  }, [serviceName]);

  useEffect(() => {
    if (isOpen) {
      setConfirmKey(null);
      setNotice(null);
      fetchHistory();
    }
  }, [isOpen, fetchHistory]);

  if (!isOpen) return null;

  const filteredEntries = entries.filter((item) => {
    if (envFilter !== 'ALL' && item.environment !== envFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        (item.branch || '').toLowerCase().includes(q) ||
        (item.user_name || '').toLowerCase().includes(q) ||
        (item.message || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleCheckoutBranch = async (entry: DeployHistoryEntry, rowKey: string) => {
    if (!entry.branch) return;
    if (confirmKey !== `checkout-${rowKey}`) {
      setConfirmKey(`checkout-${rowKey}`);
      return;
    }
    setConfirmKey(null);
    setActionPending(true);
    try {
      const res = await fetch(`/api/git/checkout/${encodeURIComponent(serviceName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branch: entry.branch })
      });
      if (res.ok) {
        setNotice({ type: 'success', text: `Checked out branch ${entry.branch}.` });
        if (onRefreshService) onRefreshService();
      } else {
        const err = await res.text();
        setNotice({ type: 'error', text: `Checkout failed: ${err}` });
      }
    } catch (e: any) {
      setNotice({ type: 'error', text: `Checkout failed: ${e.message}` });
    } finally {
      setActionPending(false);
    }
  };

  const handleRollbackDeploy = async (entry: DeployHistoryEntry, rowKey: string) => {
    if (confirmKey !== `rollback-${rowKey}`) {
      setConfirmKey(`rollback-${rowKey}`);
      return;
    }
    setConfirmKey(null);
    setActionPending(true);
    try {
      if (entry.branch) {
        const res = await fetch(`/api/git/checkout/${encodeURIComponent(serviceName)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ branch: entry.branch })
        });
        if (!res.ok) {
          const err = await res.text();
          setNotice({ type: 'error', text: `Checkout failed: ${err}` });
          setActionPending(false);
          return;
        }
      }
      if (onRefreshService) onRefreshService();
      if (onRollbackDeploy) {
        onRollbackDeploy(entry.environment, entry.message || `Rollback to ${entry.branch}`, entry.branch);
      }
      onClose();
    } catch (e: any) {
      setNotice({ type: 'error', text: `Rollback failed: ${e.message}` });
    } finally {
      setActionPending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-[var(--modal-overlay)] backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden text-[var(--text-main)] shadow-2xl font-sans">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)] shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)]">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-main)]">
                Deployment History — {serviceName}
              </h2>
              <p className="text-xs text-[var(--text-dim)]">
                Recent deployments, branch records, and quick rollback
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 border-b border-[var(--border)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 bg-[var(--bg-card)] border border-[var(--border)] rounded-md p-0.5">
            {['ALL', 'Development', 'Staging', 'Production'].map((env) => (
              <button
                key={env}
                type="button"
                onClick={() => setEnvFilter(env)}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition ${
                  envFilter === env
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                }`}
              >
                {env === 'ALL' ? 'All' : env}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter branch, user, message..."
                className="w-full h-8 pl-8 pr-3 text-xs bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            <button
              type="button"
              onClick={fetchHistory}
              disabled={loading}
              className="h-8 px-3 rounded-md border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-main)] flex items-center gap-1.5 cursor-pointer transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[var(--text-dim)] ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Notice */}
        {notice && (
          <div
            className={`mx-6 mt-4 px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 shrink-0 ${
              notice.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* History List */}
        <div className="flex-1 overflow-y-auto p-6 bg-[var(--bg-body)] min-h-0">
          {loading && entries.length === 0 ? (
            <div className="py-16 text-center text-xs text-[var(--text-dim)]">
              Loading deployment history...
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="py-16 text-center text-xs text-[var(--text-muted)] border border-[var(--border)] rounded-lg bg-[var(--bg-card)]">
              No deployment records found.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredEntries.map((entry, idx) => {
                const rowKey = `${entry.created_at}-${idx}`;
                const isSuccess = entry.status?.toLowerCase() !== 'failed' && entry.status?.toLowerCase() !== 'error';

                return (
                  <div
                    key={rowKey}
                    className="p-3.5 px-4 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            isSuccess
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                          }`}
                        >
                          {entry.status || 'success'}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)]">
                          {entry.environment}
                        </span>
                        {entry.branch && (
                          <span className="text-xs font-mono text-[var(--text-main)] flex items-center gap-1">
                            <GitBranch className="w-3 h-3 text-[var(--text-dim)]" />
                            <span>{entry.branch}</span>
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-mono text-[var(--text-dim)] break-words">
                        {entry.message || 'No deployment message'}
                      </div>

                      <div className="text-[11px] text-[var(--text-muted)] font-mono">
                        {entry.user_name || 'Developer'} • {entry.created_at}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {entry.branch && (
                        confirmKey === `checkout-${rowKey}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCheckoutBranch(entry, rowKey)}
                              disabled={actionPending}
                              className="h-7 px-2.5 text-[11px] font-semibold rounded bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKey(null)}
                              className="h-7 px-2 text-[11px] rounded border border-[var(--border)] text-[var(--text-dim)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCheckoutBranch(entry, rowKey)}
                            disabled={actionPending}
                            className="h-7 px-2.5 text-[11px] font-medium rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] flex items-center gap-1 cursor-pointer transition"
                            title={`Checkout branch ${entry.branch}`}
                          >
                            <GitBranch className="w-3 h-3 text-[var(--text-dim)]" />
                            <span>Checkout</span>
                          </button>
                        )
                      )}

                      {onRollbackDeploy && (
                        confirmKey === `rollback-${rowKey}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleRollbackDeploy(entry, rowKey)}
                              disabled={actionPending}
                              className="h-7 px-2.5 text-[11px] font-semibold rounded bg-amber-600 hover:bg-amber-500 text-white cursor-pointer"
                            >
                              Confirm Rollback
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKey(null)}
                              className="h-7 px-2 text-[11px] rounded border border-[var(--border)] text-[var(--text-dim)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRollbackDeploy(entry, rowKey)}
                            disabled={actionPending}
                            className="h-7 px-2.5 text-[11px] font-medium rounded-md border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 flex items-center gap-1 cursor-pointer transition"
                            title="Checkout this branch and re-deploy"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Rollback</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[var(--border)] flex justify-end bg-[var(--bg-card)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 h-8 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
