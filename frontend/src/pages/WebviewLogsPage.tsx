import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  RefreshCw,
  Maximize2,
  Minimize2,
  Activity,
  Lock,
  Unlock,
  MousePointer
} from 'lucide-react';
import { Service } from '../types';
import { getServiceLogUrl } from '../components/modals/MultiWebviewLogsModal';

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
  const [iframeKey, setIframeKey] = useState<number>(Date.now());
  const [interactiveServices, setInteractiveServices] = useState<Record<string, boolean>>({});
  const [globalScrollMode, setGlobalScrollMode] = useState<boolean>(true);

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
    setIframeKey(Date.now());
  };

  const handleOpenAllInTabs = () => {
    activeServices.forEach(s => {
      const url = getServiceLogUrl(s, currentEnv, devAgentUrl, stgAgentUrl, prodAgentUrl);
      if (url) {
        window.open(url, '_blank');
      }
    });
  };

  const handleBack = () => {
    if (onBackToDashboard) {
      onBackToDashboard();
    } else {
      navigate('/');
    }
  };

  const toggleServiceInteraction = (name: string) => {
    setInteractiveServices(prev => ({
      ...prev,
      [name]: !prev[name]
    }));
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
              Live Logs Grid
            </h1>
            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-dim)] shrink-0">
              {activeServices.length}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Environment Switcher */}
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
            onClick={() => setGlobalScrollMode(!globalScrollMode)}
            className={`h-8 px-3 rounded-md border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
              globalScrollMode
                ? 'bg-[var(--bg-elevated)] border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-main)]'
                : 'bg-amber-500/10 border-amber-500/40 text-amber-400'
            }`}
            title="Toggle between grid scrolling and direct iframe interaction"
          >
            {globalScrollMode ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{globalScrollMode ? 'Grid Scroll' : 'Interactive'}</span>
          </button>

          <button
            type="button"
            onClick={handleRefreshAll}
            className="h-8 px-3 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
            title="Refresh all views"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--text-dim)]" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAllInTabs}
            disabled={activeServices.length === 0}
            className="h-8 px-3 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
            title="Open all active log streams in new browser tabs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open All</span>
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
                const logUrl = getServiceLogUrl(svc, currentEnv, devAgentUrl, stgAgentUrl, prodAgentUrl);
                const isFullscreen = fullscreenService === svc.name;
                const metric = svc.metrics?.[currentEnv];
                const port = metric?.stats_port;
                const isInteractive = !globalScrollMode || !!interactiveServices[svc.name];

                return (
                  <div
                    key={svc.name}
                    className={`w-full min-w-0 flex flex-col bg-[var(--bg-card)] border border-[var(--border)] rounded-lg overflow-hidden ${
                      isFullscreen ? 'h-[calc(100vh-110px)]' : 'h-[660px]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="h-11 px-4 bg-[var(--bg-elevated)] border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="font-semibold text-xs text-[var(--text-main)] truncate">
                          {svc.name}
                        </span>
                        {port && (
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-dim)] shrink-0">
                            :{port}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleServiceInteraction(svc.name)}
                          className={`h-7 px-2.5 rounded border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition ${
                            isInteractive
                              ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                              : 'bg-[var(--bg-card)] border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
                          }`}
                          title={isInteractive ? 'Lock scrolling' : 'Enable interaction'}
                        >
                          {isInteractive ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          <span>{isInteractive ? 'Interactive' : 'Scroll'}</span>
                        </button>

                        {logUrl && (
                          <button
                            type="button"
                            onClick={() => window.open(logUrl, '_blank')}
                            className="h-7 px-2.5 rounded bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition"
                            title="Open in new tab"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open Tab</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setFullscreenService(isFullscreen ? null : svc.name)}
                          className="h-7 px-2.5 rounded bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition"
                          title={isFullscreen ? 'Exit fullscreen' : 'Expand'}
                        >
                          {isFullscreen ? (
                            <>
                              <Minimize2 className="w-3 h-3" />
                              <span>Collapse</span>
                            </>
                          ) : (
                            <>
                              <Maximize2 className="w-3 h-3" />
                              <span>Expand</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="flex-1 w-full h-full min-w-0 min-h-0 bg-[var(--bg-body)] relative overflow-hidden">
                      {logUrl ? (
                        <>
                          <iframe
                            key={`${svc.name}-${iframeKey}`}
                            src={logUrl}
                            title={`Logs - ${svc.name}`}
                            className="w-full h-full border-none block bg-[var(--bg-body)]"
                            style={{ pointerEvents: isInteractive ? 'auto' : 'none' }}
                            loading="lazy"
                          />
                          {!isInteractive && (
                            <div
                              onClick={() => toggleServiceInteraction(svc.name)}
                              className="absolute inset-0 cursor-pointer z-10 flex items-end justify-end p-3"
                            >
                              <div className="bg-[var(--bg-card)]/95 border border-[var(--border-strong)] text-[var(--text-main)] text-[11px] font-medium px-2.5 py-1 rounded-md shadow-lg flex items-center gap-1.5">
                                <MousePointer className="w-3 h-3 text-[var(--text-dim)]" />
                                <span>Click to interact</span>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                          Log URL unavailable
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
};
