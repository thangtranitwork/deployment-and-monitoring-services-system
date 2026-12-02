import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  Activity,
  Search
} from 'lucide-react';
import { Service } from '../types';
import { ServiceInspectorPanel } from '../components/ServiceInspectorPanel';

interface WebviewLogsPageProps {
  services: Service[];
  currentEnv: string;
  devAgentUrl?: string;
  stgAgentUrl?: string;
  prodAgentUrl?: string;
  onBackToDashboard?: () => void;
}

export const WebviewLogsPage: React.FC<WebviewLogsPageProps> = ({
  services,
  currentEnv: initialEnv,
  devAgentUrl,
  stgAgentUrl,
  prodAgentUrl,
  onBackToDashboard
}) => {
  const navigate = useNavigate();
  const [currentEnv, setCurrentEnv] = useState<string>(initialEnv || 'Development');
  const [targetServiceNames, setTargetServiceNames] = useState<string[]>([]);
  const [fullscreenService, setFullscreenService] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState<number>(Date.now());
  const [globalQuery, setGlobalQuery] = useState<string>('');

  useEffect(() => {
    const saved = localStorage.getItem('ids_target_webview_services');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTargetServiceNames(parsed);
          return;
        }
      } catch {
        // ignore
      }
    }
    const withLogs = services
      .filter(s => {
        const port = s.metrics?.[currentEnv]?.stats_port;
        return port && port !== 'N/A';
      })
      .map(s => s.name);
    setTargetServiceNames(withLogs);
  }, [services, currentEnv]);

  const activeServices = services.filter(s => {
    const hasLogPort = s.metrics?.[currentEnv]?.stats_port && s.metrics[currentEnv].stats_port !== 'N/A';
    const isTarget = targetServiceNames.length === 0 || targetServiceNames.includes(s.name);
    return hasLogPort && isTarget;
  });

  const handleRefreshAll = () => {
    setRefreshSignal(Date.now());
  };

  const handleBack = () => {
    if (onBackToDashboard) {
      onBackToDashboard();
    } else {
      navigate('/');
    }
  };

  return (
    <div className="w-screen h-screen max-h-screen bg-[var(--bg-body)] text-[var(--text-main)] flex flex-col overflow-hidden font-sans">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-50 w-full bg-[var(--header-bg)] border-b border-[var(--border)] px-5 py-2.5 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            className="h-8 px-3 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Dashboard</span>
          </button>

          <div className="h-4 w-px bg-[var(--border)] shrink-0" />

          <div className="flex items-center gap-2.5 min-w-0">
            <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
            <h1 className="text-sm font-semibold text-[var(--text-main)] truncate">
              Service Logs & Stats
            </h1>
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-dim)] shrink-0">
              {activeServices.length}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative w-56 hidden md:block">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search all logs..."
              className="w-full h-8 pl-8 pr-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </div>

          <div className="flex items-center gap-1 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md p-0.5">
            {['Development', 'Staging', 'Production'].map(env => (
              <button
                key={env}
                type="button"
                onClick={() => setCurrentEnv(env)}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition ${
                  currentEnv === env
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                }`}
              >
                {env}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefreshAll}
            className="h-8 px-3 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
            title="Refresh all panels"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--text-dim)]" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 w-full p-5 overflow-y-auto min-h-0">
        {activeServices.length === 0 ? (
          <div className="w-full py-20 px-6 flex flex-col items-center justify-center text-center bg-[var(--bg-card)] border border-[var(--border)] rounded-lg">
            <Activity className="w-10 h-10 text-[var(--text-muted)] mb-3" />
            <h3 className="text-sm font-semibold text-[var(--text-main)]">No Active Log Streams</h3>
            <p className="text-xs text-[var(--text-dim)] mt-1 mb-4">
              No services have an active stats port in {currentEnv}.
            </p>
            <button
              type="button"
              onClick={handleBack}
              className="h-8 px-4 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] text-xs font-semibold cursor-pointer transition"
            >
              Back to Dashboard
            </button>
          </div>
        ) : (
          <div
            className="grid gap-4 pb-8"
            style={{
              gridTemplateColumns:
                fullscreenService || activeServices.length === 1
                  ? '1fr'
                  : 'repeat(2, minmax(0, 1fr))'
            }}
          >
            {activeServices
              .filter(s => !fullscreenService || s.name === fullscreenService)
              .map(svc => {
                const isFullscreen = fullscreenService === svc.name;
                const port = svc.metrics?.[currentEnv]?.stats_port;

                return (
                  <div
                    key={svc.name}
                    className={isFullscreen ? 'h-[calc(100vh-110px)]' : 'h-[580px]'}
                  >
                    <ServiceInspectorPanel
                      serviceName={svc.name}
                      currentEnv={currentEnv}
                      statsPort={port}
                      devAgentUrl={devAgentUrl}
                      stgAgentUrl={stgAgentUrl}
                      prodAgentUrl={prodAgentUrl}
                      refreshSignal={refreshSignal}
                      globalQuery={globalQuery}
                      isExpanded={isFullscreen}
                      onToggleExpand={() => setFullscreenService(isFullscreen ? null : svc.name)}
                      compact={!isFullscreen}
                    />
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
};
