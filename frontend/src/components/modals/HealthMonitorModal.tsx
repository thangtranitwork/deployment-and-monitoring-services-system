import React, { useState, useEffect } from 'react';
import { RefreshCw, Activity, X, FileText, ArrowLeft } from 'lucide-react';
import { CyberLoader } from '../CyberLoader';
import { ServiceInspectorPanel } from '../ServiceInspectorPanel';

interface HealthMonitorModalProps {
  isOpen: boolean;
  onClose: () => void;
  devAgentUrl?: string;
  stgAgentUrl?: string;
  prodAgentUrl?: string;
}

interface ServiceMetric {
  status?: string;
  pid?: string;
  service: string;
  cpu?: string;
  memory?: string;
  uptime?: string;
  threads?: number;
  ports?: string[];
  stats_port?: string;
  binary_mtime?: number;
}

export const HealthMonitorModal: React.FC<HealthMonitorModalProps> = ({
  isOpen,
  onClose,
  devAgentUrl,
  stgAgentUrl,
  prodAgentUrl
}) => {
  const [env, setEnv] = useState<string>('Development');
  const [metrics, setMetrics] = useState<ServiceMetric[]>([]);
  const [sortCol, setSortCol] = useState<keyof ServiceMetric>('service');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [inspectingService, setInspectingService] = useState<{ name: string; statsPort?: string } | null>(null);

  const fetchMetrics = async () => {
    try {
      const res = await fetch(`/api/agent-metrics?env=${encodeURIComponent(env)}`);
      if (res.ok) {
        const raw = await res.json();
        let list: ServiceMetric[] = [];

        if (Array.isArray(raw)) {
          list = raw;
        } else if (raw && typeof raw === 'object') {
          if (Array.isArray(raw.metrics)) {
            list = raw.metrics;
          } else {
            list = Object.keys(raw).map(key => ({
              service: key,
              ...raw[key]
            }));
          }
        }

        setMetrics(list);
        setLastUpdated(new Date().toLocaleTimeString());
      }
    } catch (e) {
      setMetrics([]);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setInspectingService(null);
      fetchMetrics();
      const interval = setInterval(fetchMetrics, 3000);
      return () => clearInterval(interval);
    }
  }, [isOpen, env]);

  if (!isOpen) return null;

  const safeMetrics = Array.isArray(metrics) ? metrics : [];

  const parseMemMb = (memStr?: string): number => {
    if (!memStr || memStr === '-' || memStr === 'N/A') return 0;
    const parts = memStr.toLowerCase().split(' ');
    let val = parseFloat(parts[0]) || 0;
    if (parts[1] === 'gib' || parts[1] === 'gb') val *= 1024;
    if (parts[1] === 'kib' || parts[1] === 'kb') val /= 1024;
    return val;
  };

  const totalCount = safeMetrics.length;
  const runningMetrics = safeMetrics.filter(m => m.status === 'RUNNING');
  const runningCount = runningMetrics.length;

  let totalCpu = 0;
  let totalMemMb = 0;
  runningMetrics.forEach(m => {
    totalCpu += parseFloat(m.cpu || '0') || 0;
    totalMemMb += parseMemMb(m.memory);
  });

  const avgCpu = runningCount > 0 ? (totalCpu / runningCount).toFixed(1) : '0.0';
  const memFormatted = totalMemMb >= 1024 ? `${(totalMemMb / 1024).toFixed(2)} GB` : `${totalMemMb.toFixed(0)} MB`;

  const sortedMetrics = [...safeMetrics].sort((a, b) => {
    let valA: any = a[sortCol] ?? '';
    let valB: any = b[sortCol] ?? '';

    if (sortCol === 'cpu') {
      valA = parseFloat(valA) || 0;
      valB = parseFloat(valB) || 0;
    } else if (sortCol === 'memory') {
      valA = parseMemMb(valA);
      valB = parseMemMb(valB);
    }

    if (valA < valB) return sortAsc ? -1 : 1;
    if (valA > valB) return sortAsc ? 1 : -1;
    return 0;
  });

  const handleSort = (col: keyof ServiceMetric) => {
    if (sortCol === col) {
      setSortAsc(!sortAsc);
    } else {
      setSortCol(col);
      setSortAsc(true);
    }
  };

  const handleOpenLogs = (serviceName: string, statsPort?: string) => {
    if (!statsPort || statsPort === 'N/A') return;
    setInspectingService({ name: serviceName, statsPort });
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/80  flex items-center justify-center p-4">
      <div className="relative w-[95vw] max-w-6xl h-[92vh] max-h-[92vh] bg-[var(--bg-card)] border border-[var(--border)] rounded-lg shadow-[0_25px_60px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.15)] flex flex-col overflow-hidden text-[var(--text-main)]">
        {/* Header */}
        <div className="px-6 py-3.5 border-b border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)] shrink-0">
          <div className="flex items-center gap-2.5">
            {inspectingService ? (
              <button
                type="button"
                onClick={() => setInspectingService(null)}
                className="h-7 px-2.5 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] text-xs font-medium text-[var(--text-main)] flex items-center gap-1.5 cursor-pointer transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            ) : (
              <div className="w-7 h-7 rounded-md bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center">
                <Activity className="w-3.5 h-3.5 text-[var(--text-main)]" />
              </div>
            )}
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              {inspectingService
                ? `${inspectingService.name} — ${env}`
                : 'Server Health & Metrics'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] transition cursor-pointer"
            title="Close"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {inspectingService ? (
          <div className="flex-1 p-4 bg-[var(--bg-body)] min-h-0">
            <ServiceInspectorPanel
              serviceName={inspectingService.name}
              currentEnv={env}
              statsPort={inspectingService.statsPort}
              devAgentUrl={devAgentUrl}
              stgAgentUrl={stgAgentUrl}
              prodAgentUrl={prodAgentUrl}
              hideHeader
            />
          </div>
        ) : (
          <>
            {/* Top Summary Widgets Row */}
        <div className="p-4 px-6 border-b border-[var(--border)] bg-[var(--bg-elevated)] grid grid-cols-4 gap-4">
          <div className="p-3 bg-[var(--bg-card)] rounded-lg border border-[var(--border)]">
            <div className="text-[10px] font-semibold text-[var(--text-dim)] uppercase tracking-wider">Environment</div>
            <div className="text-sm font-semibold text-[var(--text-main)] mt-1">{env}</div>
          </div>
          <div className="p-3 bg-[var(--bg-card)] rounded-lg border border-[var(--border)]">
            <div className="text-[10px] font-semibold text-[var(--text-dim)] uppercase tracking-wider">Running</div>
            <div className="text-sm font-semibold text-[var(--text-main)] mt-1 font-mono">{runningCount} / {totalCount}</div>
          </div>
          <div className="p-3 bg-[var(--bg-card)] rounded-lg border border-[var(--border)]">
            <div className="text-[10px] font-semibold text-[var(--text-dim)] uppercase tracking-wider">Avg CPU</div>
            <div className="text-sm font-semibold text-[var(--text-main)] mt-1 font-mono">{avgCpu}%</div>
          </div>
          <div className="p-3 bg-[var(--bg-card)] rounded-lg border border-[var(--border)]">
            <div className="text-[10px] font-semibold text-[var(--text-dim)] uppercase tracking-wider">Memory</div>
            <div className="text-sm font-semibold text-amber-400 mt-1 font-mono">{memFormatted}</div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 border-b border-[var(--border)] bg-[var(--bg-elevated)] flex justify-between items-center">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--text-dim)] mr-1">Environment:</span>
            {['Development', 'Staging', 'Production'].map(target => (
              <button
                key={target}
                type="button"
                onClick={() => setEnv(target)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition cursor-pointer ${
                  env === target ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]' : 'bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
                }`}
              >
                {target}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--text-dim)]">
            <span>Updated: <strong className="text-[var(--text-main)] font-mono">{lastUpdated || 'Connecting...'}</strong></span>
            <button type="button" onClick={fetchMetrics} className="p-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[var(--text-main)] cursor-pointer transition" title="Refresh">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Metrics Table */}
        <div className="flex-1 overflow-y-auto p-6 bg-[var(--bg-body)]">
          <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--bg-card)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-dim)] font-semibold">
                  <th className="p-3 cursor-pointer" onClick={() => handleSort('status')}>Status</th>
                  <th className="p-3 cursor-pointer" onClick={() => handleSort('service')}>Service</th>
                  <th className="p-3 cursor-pointer" onClick={() => handleSort('pid')}>PID</th>
                  <th className="p-3 cursor-pointer" onClick={() => handleSort('cpu')}>CPU %</th>
                  <th className="p-3 cursor-pointer" onClick={() => handleSort('memory')}>Memory</th>
                  <th className="p-3 cursor-pointer" onClick={() => handleSort('uptime')}>Uptime</th>
                  <th className="p-3">Ports</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {sortedMetrics.map((m) => {
                  const hasStats = m.stats_port && m.stats_port !== 'N/A';
                  return (
                    <tr key={m.service} className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--bg-elevated)]/60 font-mono">
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          m.status === 'RUNNING' ? 'bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)]' : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        }`}>
                          {m.status || 'STOPPED'}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-[var(--text-main)] font-sans">{m.service}</td>
                      <td className="p-3 text-[var(--text-main)]">{m.pid || 'N/A'}</td>
                      <td className={`p-3 font-semibold ${m.status === 'RUNNING' ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>{m.cpu || '0%'}</td>
                      <td className="p-3 text-amber-400">{m.memory || '0 MB'}</td>
                      <td className="p-3 text-[var(--text-dim)]">{m.uptime || 'N/A'}</td>
                      <td className="p-3 text-[var(--text-main)]">
                        {m.ports && m.ports.length > 0 ? m.ports.join(', ') : 'N/A'}
                      </td>
                      <td className="p-3 text-right font-sans">
                        {hasStats ? (
                          <button
                            type="button"
                            onClick={() => handleOpenLogs(m.service, m.stats_port)}
                            className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <FileText className="w-3 h-3 text-[var(--text-dim)]" />
                            <span>Logs</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {sortedMetrics.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-xs text-[var(--text-dim)]">
                      <CyberLoader size="md" title={`Loading ${env} metrics...`} subtitle="Connecting to agent metrics stream" />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
          </>
        )}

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
