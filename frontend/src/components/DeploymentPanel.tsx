import React, { useState, useEffect, lazy, Suspense } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, RefreshCw, FileText, Play } from 'lucide-react';
import { Service, WorkspaceItem } from '../types';
import type { DeployHistoryEntry } from './modals/DeployHistoryModal';

const DeployHistoryModal = lazy(() =>
  import('./modals/DeployHistoryModal').then((m) => ({ default: m.DeployHistoryModal }))
);

interface DeploymentPanelProps {
  selectedService: Service | null;
  workspaces: WorkspaceItem[];
  activeWorkspaceId: string;
  userName: string;
  currentEnv: string;
  onEnvChange: (env: string) => void;
  onWorkspaceChange: (wsId: string) => void;
  onTriggerDeploy: (msg: string) => void;
  isDeploying: boolean;
  onRefresh?: () => void;
  onOpenLogs?: () => void;
}

export const DeploymentPanel: React.FC<DeploymentPanelProps> = ({
  selectedService,
  workspaces,
  activeWorkspaceId,
  userName,
  currentEnv,
  onEnvChange,
  onWorkspaceChange,
  onTriggerDeploy,
  isDeploying,
  onRefresh,
  onOpenLogs
}) => {
  const [deployMsg, setDeployMsg] = useState<string>(selectedService?.last_commit || '');
  const [commitHistory, setCommitHistory] = useState<string[]>([]);
  const [msgIndex, setMsgIndex] = useState<number>(0);
  const [lastDeploy, setLastDeploy] = useState<DeployHistoryEntry | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedService?.name) {
      setLastDeploy(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/history/${encodeURIComponent(selectedService.name)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data) && data.length > 0) {
          setLastDeploy(data[0]);
        } else {
          setLastDeploy(null);
        }
      })
      .catch(() => {
        if (!cancelled) setLastDeploy(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedService?.name, isDeploying]);

  useEffect(() => {
    const initialMsg = selectedService?.last_commit || '';
    setDeployMsg(initialMsg);
    setMsgIndex(0);

    if (!selectedService?.name) {
      setCommitHistory([]);
      return;
    }

    let cancelled = false;
    const fallbackList = initialMsg ? [initialMsg] : [];
    setCommitHistory(fallbackList);

    fetch(`/api/git/commits/${encodeURIComponent(selectedService.name)}`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (cancelled || !data) return;
        const rawCommits = Array.isArray(data) ? data : (data.commits || []);
        const messages: string[] = [];
        const seen = new Set<string>();

        if (initialMsg) {
          seen.add(initialMsg);
          messages.push(initialMsg);
        }

        for (const c of rawCommits) {
          const msg = String(c?.subject || c?.message || '').trim();
          if (msg && !seen.has(msg)) {
            seen.add(msg);
            messages.push(msg);
          }
        }

        if (messages.length > 0) {
          setCommitHistory(messages);
        }
      })
      .catch(() => {
        // Keep initial commit fallback on network error
      });

    return () => {
      cancelled = true;
    };
  }, [selectedService?.name, selectedService?.last_commit]);

  const hasScript = selectedService
    ? currentEnv === 'Development'
      ? selectedService.has_dev
      : currentEnv === 'Staging'
      ? selectedService.has_stg
      : selectedService.has_prod
    : false;

  const handlePrevMsg = () => {
    if (commitHistory.length === 0) return;
    const nextIdx = msgIndex < 0
      ? (commitHistory.length > 1 ? 1 : 0)
      : (msgIndex + 1 >= commitHistory.length ? 0 : msgIndex + 1);
    setMsgIndex(nextIdx);
    setDeployMsg(commitHistory[nextIdx]);
  };

  const handleNextMsg = () => {
    if (commitHistory.length === 0) return;
    const nextIdx = msgIndex <= 0 ? commitHistory.length - 1 : msgIndex - 1;
    setMsgIndex(nextIdx);
    setDeployMsg(commitHistory[nextIdx]);
  };

  return (
    <div className="flex flex-col gap-3 shrink-0">
      {/* Top Header Card */}
      <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] flex flex-col gap-3.5">
        <div className="flex justify-between items-center text-xs border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-muted)] font-mono text-[11px] uppercase tracking-wider">Workspace</span>
            <div className="relative inline-flex items-center">
              <select
                value={activeWorkspaceId}
                onChange={(e) => onWorkspaceChange(e.target.value)}
                className="bg-[var(--bg-elevated)] border border-[var(--border)] hover:border-[var(--border-strong)] rounded-md pl-2.5 pr-7 py-1 text-[var(--text-main)] text-xs font-medium focus:outline-none focus:border-[var(--border-strong)] cursor-pointer appearance-none transition"
              >
                {workspaces.map(w => (
                  <option key={w.id} value={w.id} className="bg-[var(--bg-card)] text-[var(--text-main)]">
                    {w.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-dim)] pointer-events-none absolute right-2" />
            </div>
          </div>

          <div className="text-[var(--text-muted)] font-mono text-[11px]">
            User: <strong className="text-[var(--text-main)] font-semibold">{userName || 'Developer'}</strong>
          </div>
        </div>

        {/* Environment & Deploy Message Controls */}
        <div className="flex justify-between items-end gap-4 flex-wrap">
          {/* Environment Switcher */}
          <div className="flex flex-col gap-1.5">
            <div className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
              ENVIRONMENT
            </div>
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)]">
              <button
                type="button"
                onClick={() => onEnvChange('Development')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition cursor-pointer ${
                  currentEnv === 'Development'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'bg-transparent text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                Development
              </button>

              <button
                type="button"
                onClick={() => onEnvChange('Staging')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition cursor-pointer ${
                  currentEnv === 'Staging'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'bg-transparent text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                Staging
              </button>

              {selectedService?.has_prod && (
                <button
                  type="button"
                  onClick={() => onEnvChange('Production')}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition cursor-pointer ${
                    currentEnv === 'Production'
                      ? 'bg-rose-600 text-white font-semibold'
                      : 'bg-transparent text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  Production
                </button>
              )}
            </div>
          </div>

          {/* Deploy Message Input & History Controls */}
          <div className="flex-1 min-w-[240px] max-w-xl flex flex-col gap-1.5">
            <div className="text-[10px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider">
              DEPLOY MESSAGE
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMsg}
                disabled={commitHistory.length <= 1}
                title="Commit trước đó"
                className="h-9 px-2 border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] rounded-md transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <input
                type="text"
                value={deployMsg}
                onChange={(e) => setDeployMsg(e.target.value)}
                placeholder="Deployment description..."
                className="flex-1 h-9 px-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] focus:border-[var(--border-strong)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition font-mono"
              />

              <button
                type="button"
                onClick={handleNextMsg}
                disabled={commitHistory.length <= 1}
                title="Commit mới hơn"
                className="h-9 px-2 border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] rounded-md transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh Service Info"
              className="h-9 px-2.5 border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] rounded-md text-xs cursor-pointer transition flex items-center justify-center"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenLogs}
              title="View Real-time Logs / Stats Port"
              className="h-9 px-3 text-xs font-medium border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] rounded-md cursor-pointer transition flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 opacity-75" />
              <span>Logs</span>
            </button>
            <button
              id="btn-run"
              type="button"
              disabled={!selectedService || !hasScript || isDeploying}
              onClick={() => onTriggerDeploy(deployMsg)}
              className="h-9 px-4 rounded-md flex items-center gap-1.5 text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-bg)] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Play className={`w-3.5 h-3.5 ${isDeploying ? 'animate-pulse' : ''}`} />
              <span>{isDeploying ? 'Deploying...' : 'Run Deploy'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      {selectedService &&
        (() => {
          const m = selectedService.metrics?.[currentEnv];
          const isUp = m && (m.status === 'RUNNING' || m.status === 'UP' || !!m.pid);
          const cpuVal = m?.cpu ? (m.cpu.includes('%') ? m.cpu : `${m.cpu}%`) : selectedService.cpu || '0.0%';
          const memVal = m?.memory || selectedService.memory || '0 MB';
          const uptimeVal = m?.uptime || selectedService.uptime || '00:00:00';
          const portsVal = Array.isArray(m?.ports) ? m.ports.join(', ') : m?.ports || selectedService.ports || 'N/A';

          return (
            <div className="grid grid-cols-4 divide-x divide-[var(--border)] py-3 px-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-center">
              <div className="px-2">
                <div className="text-[10px] font-mono font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  CPU USAGE
                </div>
                <div
                  className={`text-lg font-mono font-semibold mt-1 ${
                    isUp ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {cpuVal}
                </div>
              </div>

              <div className="px-2">
                <div className="text-[10px] font-mono font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  MEMORY
                </div>
                <div
                  className={`text-lg font-mono font-semibold mt-1 ${
                    isUp ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {memVal}
                </div>
              </div>

              <div className="px-2">
                <div className="text-[10px] font-mono font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  UPTIME
                </div>
                <div className="text-lg font-mono font-semibold text-[var(--text-main)] mt-1">{uptimeVal}</div>
              </div>

              <div className="px-2">
                <div className="text-[10px] font-mono font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  PORTS
                </div>
                <div className="text-xs font-mono font-medium text-[var(--text-dim)] mt-2 truncate" title={String(portsVal)}>
                  {portsVal}
                </div>
              </div>
            </div>
          );
        })()}

      {/* History Bar */}
      <div className="px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] flex justify-between items-center gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0 flex-1 text-[var(--text-muted)] font-mono text-[11px] truncate">
          {lastDeploy ? (
            <>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase shrink-0 ${
                  lastDeploy.status?.toLowerCase() !== 'failed' && lastDeploy.status?.toLowerCase() !== 'error'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                }`}
              >
                {lastDeploy.status || 'success'}
              </span>
              <span className="truncate">
                Last deploy: <strong className="text-[var(--text-main)]">{lastDeploy.created_at}</strong> •{' '}
                {lastDeploy.user_name || 'Developer'} • {lastDeploy.environment}
                {lastDeploy.branch ? ` • ${lastDeploy.branch}` : ''}
              </span>
            </>
          ) : (
            <span>Last deploy: —</span>
          )}
        </div>
        <button
          type="button"
          disabled={!selectedService}
          onClick={() => setIsHistoryOpen(true)}
          className="px-2.5 py-1 text-[11px] font-mono border border-[var(--border)] rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] text-[var(--text-main)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition shrink-0"
        >
          View More
        </button>
      </div>

      {isHistoryOpen && selectedService && (
        <Suspense fallback={null}>
          <DeployHistoryModal
            isOpen={isHistoryOpen}
            onClose={() => setIsHistoryOpen(false)}
            serviceName={selectedService.name}
            onRefreshService={onRefresh}
            onRollbackDeploy={(env, message) => {
              onEnvChange(env);
              setDeployMsg(message);
              onTriggerDeploy(message);
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
