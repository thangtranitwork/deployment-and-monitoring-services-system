import React from 'react';
import { Layers, FileText, GitBranch, Archive, Search } from 'lucide-react';
import { Service } from '../types';

interface ServiceSidebarProps {
  services: Service[];
  selectedService: Service | null;
  searchQuery: string;
  currentEnv?: string;
  onSearchChange: (q: string) => void;
  onSelectService: (service: Service) => void;
  onOpenMultiWebviewLogs?: (targetServiceNames?: string[]) => void;
  onOpenSingleWebviewLog?: (serviceName: string) => void;
}

export const ServiceSidebar: React.FC<ServiceSidebarProps> = ({
  services,
  selectedService,
  searchQuery,
  currentEnv = 'Development',
  onSearchChange,
  onSelectService,
  onOpenMultiWebviewLogs
}) => {
  const filterServices = (list: Service[], query: string) => {
    if (!query.trim()) return list;
    const q = query.toLowerCase().trim();
    if (q.includes(',')) {
      const parts = q.split(',').map(s => s.trim()).filter(Boolean);
      return list.filter(s => parts.some(p => s.name.toLowerCase().includes(p)));
    }
    const terms = q.split(/\s+/).filter(Boolean);
    return list.filter(s => terms.every(t => s.name.toLowerCase().includes(t)));
  };

  const filtered = filterServices(services, searchQuery);

  const hasLogPort = (svc: Service): boolean => {
    const metric = svc.metrics?.[currentEnv];
    return !!(metric && metric.stats_port && metric.stats_port !== 'N/A');
  };

  const filteredWithLogs = filtered.filter(hasLogPort);
  const servicesWithLogsCount = filteredWithLogs.length;

  return (
    <aside className="w-72 md:w-80 border-r border-[var(--border)] bg-[var(--bg-card)] flex flex-col shrink-0 overflow-hidden h-full">
      <div className="h-11 px-3 border-b border-[var(--border)] flex justify-between items-center shrink-0">
        <div className="flex items-center gap-2">
          <Layers className="w-3.5 h-3.5 text-[var(--text-dim)]" />
          <span className="text-[11px] font-bold text-[var(--text-dim)] uppercase tracking-wider font-mono">
            SERVICES ({services.length})
          </span>
        </div>

        {servicesWithLogsCount > 0 ? (
          <button
            type="button"
            onClick={() => {
              const targetNames = filteredWithLogs.map(s => s.name);
              localStorage.setItem('ids_target_webview_services', JSON.stringify(targetNames));
              onOpenMultiWebviewLogs?.(targetNames);
            }}
            title={`Open webview live logs grid page for ${servicesWithLogsCount} service(s)`}
            className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-dim)] border border-[var(--border)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] hover:text-[var(--text-main)] transition cursor-pointer flex items-center gap-1"
          >
            <FileText className="w-3 h-3" />
            <span>Logs ({servicesWithLogsCount})</span>
          </button>
        ) : (
          <span className="text-[10px] text-[var(--text-muted)] font-mono">No Logs</span>
        )}
      </div>

      <div className="p-2.5 border-b border-[var(--border)] shrink-0">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter services..."
            className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] focus:border-[var(--border-strong)] rounded-md pl-8 pr-2.5 py-1.5 text-xs text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none transition font-mono"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
        {filtered.map(svc => {
          const isSelected = selectedService?.name === svc.name;
          const isSuggest = (svc.ahead || 0) > 0 || (svc.ahead_staging || 0) > 0;
          const hasStash = svc.has_stash;

          const dUp =
            svc.metrics?.Development &&
            (svc.metrics.Development.status === 'RUNNING' || svc.metrics.Development.status === 'UP');
          const sUp =
            svc.metrics?.Staging &&
            (svc.metrics.Staging.status === 'RUNNING' || svc.metrics.Staging.status === 'UP');

          return (
            <div
              key={svc.name}
              onClick={() => onSelectService(svc)}
              className={`px-2.5 py-2 rounded-md cursor-pointer transition border flex flex-col gap-1 ${
                isSelected
                  ? 'bg-[var(--bg-active)] text-[var(--text-main)] border-[var(--border-strong)]'
                  : 'bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex justify-between items-center gap-1.5">
                <div
                  className={`text-xs truncate flex-1 flex items-center gap-1.5 text-[var(--text-main)] ${
                    isSelected ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  <span className="truncate">{svc.name}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {svc.metrics && (
                    <div
                      className="flex gap-1 items-center"
                      title={`Dev: ${dUp ? 'UP' : 'DOWN'}, Stg: ${sUp ? 'UP' : 'DOWN'}`}
                    >
                      <div className={`w-1.5 h-1.5 rounded-full ${dUp ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'}`} />
                      <div className={`w-1.5 h-1.5 rounded-full ${sUp ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'}`} />
                    </div>
                  )}
                  {hasStash && (
                    <span title="Has Git Stash" className="text-[var(--text-dim)]">
                      <Archive className="w-3 h-3" />
                    </span>
                  )}
                  {isSuggest && (
                    <span
                      className="text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border-strong)]"
                      title={`Has un-deployed changes (Ahead: +${svc.ahead || 0}, Staging: +${svc.ahead_staging || 0})`}
                    >
                      +{Math.max(svc.ahead || 0, svc.ahead_staging || 0)}
                    </span>
                  )}
                </div>
              </div>

              <div className="text-[11px] flex flex-col gap-0.5">
                <div className="flex justify-between items-center gap-2">
                  <span
                    className={`font-mono text-[10.5px] truncate flex items-center gap-1 ${
                      isSelected ? 'text-[var(--text-main)]' : 'text-[var(--text-dim)]'
                    }`}
                  >
                    <GitBranch className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{svc.branch}</span>
                  </span>
                  {svc.staged_changes ? (
                    <span className="text-[9px] font-mono bg-[var(--bg-elevated)] text-[var(--text-main)] border border-[var(--border)] px-1 rounded shrink-0">
                      S:{svc.staged_changes}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10.5px] text-[var(--text-muted)] truncate block">
                  {svc.last_commit || '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
};
