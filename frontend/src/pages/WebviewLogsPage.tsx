import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  Activity,
  Search,
  LayoutGrid,
  List,
  ArrowUpDown,
  Eye,
  CheckSquare,
  Square
} from 'lucide-react';
import { Service } from '../types';
import {
  ServiceInspectorPanel,
  LogDetailModal,
  resolveServiceBaseUrl,
  parseLogEntry,
  formatLogTimestamp,
  matchesBooleanQuery,
  ParsedLogLine,
  LogsApiResponse,
  INLINE_CHAR_LIMIT
} from '../components/ServiceInspectorPanel';

interface WebviewLogsPageProps {
  services: Service[];
  currentEnv: string;
  devAgentUrl?: string;
  stgAgentUrl?: string;
  prodAgentUrl?: string;
  onBackToDashboard?: () => void;
}

interface TimelineLogEntry extends ParsedLogLine {
  serviceName: string;
  timestampMs: number;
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
  const [viewMode, setViewMode] = useState<'grid' | 'timeline'>('grid');
  const [targetServiceNames, setTargetServiceNames] = useState<string[]>([]);
  const [fullscreenService, setFullscreenService] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState<number>(Date.now());
  const [globalQuery, setGlobalQuery] = useState<string>('');

  // Unified Timeline state
  const [timelineServices, setTimelineServices] = useState<Set<string>>(new Set());
  const [timelineQuery, setTimelineQuery] = useState<string>('');
  const [timelineLevel, setTimelineLevel] = useState<string>('ALL');
  const [timelineLimit, setTimelineLimit] = useState<number>(200);
  const [timelineSortAsc, setTimelineSortAsc] = useState<boolean>(false);
  const [timelineLoading, setTimelineLoading] = useState<boolean>(false);
  const [timelineRawEntries, setTimelineRawEntries] = useState<TimelineLogEntry[]>([]);
  const [timelineErrors, setTimelineErrors] = useState<string[]>([]);
  const [detailTarget, setDetailTarget] = useState<{ line: ParsedLogLine; service: string } | null>(null);
  const timelineAbortRef = useRef<AbortController | null>(null);
  const timelineInitializedEnvRef = useRef<string>('');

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

  const activeServices = useMemo(() => {
    return services.filter(s => {
      const hasLogPort = s.metrics?.[currentEnv]?.stats_port && s.metrics[currentEnv].stats_port !== 'N/A';
      const isTarget = targetServiceNames.length === 0 || targetServiceNames.includes(s.name);
      return hasLogPort && isTarget;
    });
  }, [services, currentEnv, targetServiceNames]);

  useEffect(() => {
    if (activeServices.length > 0 && timelineInitializedEnvRef.current !== currentEnv) {
      timelineInitializedEnvRef.current = currentEnv;
      setTimelineServices(new Set(activeServices.map(s => s.name)));
    }
  }, [activeServices, currentEnv]);

  const fetchUnifiedTimeline = useCallback(async () => {
    if (timelineAbortRef.current) {
      timelineAbortRef.current.abort();
    }
    const batchController = new AbortController();
    timelineAbortRef.current = batchController;

    const selected = activeServices.filter(s => timelineServices.has(s.name));
    if (selected.length === 0) {
      setTimelineRawEntries([]);
      setTimelineErrors([]);
      setTimelineLoading(false);
      return;
    }

    setTimelineLoading(true);
    setTimelineErrors([]);

    const trimmedQ = timelineQuery.trim();
    const fetchLines = timelineLevel !== 'ALL' || trimmedQ !== '' ? Math.max(timelineLimit, 500) : timelineLimit;
    let serverQueryParam = '';
    if (trimmedQ && !trimmedQ.includes('&') && !trimmedQ.includes('|')) {
      serverQueryParam = trimmedQ;
    } else if (trimmedQ.includes('&') && !trimmedQ.includes('|')) {
      serverQueryParam = trimmedQ.split('&').map(t => t.trim()).find(Boolean) || '';
    }

    const fetchOneService = async (svc: Service): Promise<TimelineLogEntry[]> => {
      const port = svc.metrics?.[currentEnv]?.stats_port;
      const baseUrl = resolveServiceBaseUrl(currentEnv, port, devAgentUrl, stgAgentUrl, prodAgentUrl);
      if (!baseUrl) {
        throw new Error(`${svc.name}: no active stats port`);
      }

      const params = new URLSearchParams({
        file: 'logs/app.log',
        limit: String(fetchLines)
      });
      if (serverQueryParam) params.set('q', serverQueryParam);

      const reqController = new AbortController();
      const onBatchAbort = () => reqController.abort();
      batchController.signal.addEventListener('abort', onBatchAbort);
      const timeoutId = setTimeout(() => reqController.abort(), 8000);

      try {
        const res = await fetch(`${baseUrl}/api/logs?${params.toString()}`, {
          signal: reqController.signal
        });
        if (!res.ok) throw new Error(`${svc.name}: HTTP ${res.status}`);
        let data: LogsApiResponse = await res.json();

        if (
          Array.isArray(data.files) &&
          data.files.length > 0 &&
          (!Array.isArray(data.content) || data.content.length === 0) &&
          data.files[0] !== 'logs/app.log'
        ) {
          params.set('file', data.files[0]);
          const retryRes = await fetch(`${baseUrl}/api/logs?${params.toString()}`, {
            signal: reqController.signal
          });
          if (retryRes.ok) {
            data = await retryRes.json();
          }
        }

        const content = Array.isArray(data.content) ? data.content : [];
        return content.map((entry): TimelineLogEntry => {
          const parsed = parseLogEntry(entry);
          const ms = parsed.timestamp ? Date.parse(parsed.timestamp) : 0;
          return {
            ...parsed,
            serviceName: svc.name,
            timestampMs: Number.isNaN(ms) ? 0 : ms
          };
        });
      } catch (err: any) {
        if (err?.name === 'AbortError' && !batchController.signal.aborted) {
          throw new Error(`${svc.name}: timeout (8s)`);
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
        batchController.signal.removeEventListener('abort', onBatchAbort);
      }
    };

    const results = await Promise.allSettled(selected.map(fetchOneService));

    if (batchController.signal.aborted) {
      return;
    }

    const merged: TimelineLogEntry[] = [];
    const errors: string[] = [];
    results.forEach((r) => {
      if (r.status === 'fulfilled') {
        merged.push(...r.value);
      } else if (r.reason?.name !== 'AbortError') {
        errors.push(r.reason?.message || 'Failed to fetch logs');
      }
    });

    setTimelineRawEntries(merged);
    setTimelineErrors(errors);
    setTimelineLoading(false);
  }, [activeServices, timelineServices, timelineQuery, timelineLevel, timelineLimit, currentEnv, devAgentUrl, stgAgentUrl, prodAgentUrl]);

  useEffect(() => {
    if (viewMode === 'timeline') {
      fetchUnifiedTimeline();
    } else if (timelineAbortRef.current) {
      timelineAbortRef.current.abort();
      setTimelineLoading(false);
    }
    return () => {
      timelineAbortRef.current?.abort();
    };
  }, [viewMode, currentEnv]);

  const filteredTimelineEntries = useMemo(() => {
    const filtered = timelineRawEntries.filter((item) => {
      if (timelineLevel !== 'ALL') {
        if (item.level) {
          if (item.level !== timelineLevel) return false;
        } else {
          const upper = item.raw.toUpperCase();
          if (!upper.includes(`[${timelineLevel}]`) && !upper.includes(` ${timelineLevel} `)) {
            return false;
          }
        }
      }
      if (timelineQuery.trim() && !matchesBooleanQuery(item.raw, timelineQuery)) {
        return false;
      }
      return true;
    });

    return filtered.sort((a, b) =>
      timelineSortAsc ? a.timestampMs - b.timestampMs : b.timestampMs - a.timestampMs
    );
  }, [timelineRawEntries, timelineLevel, timelineQuery, timelineSortAsc]);

  const handleRefreshAll = () => {
    if (viewMode === 'timeline') {
      fetchUnifiedTimeline();
    } else {
      setRefreshSignal(Date.now());
    }
  };

  const handleBack = () => {
    if (onBackToDashboard) {
      onBackToDashboard();
    } else {
      navigate('/');
    }
  };

  const toggleTimelineService = (name: string) => {
    setTimelineServices(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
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
          {/* Grid vs Unified Timeline Toggle */}
          <div className="flex items-center gap-0.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
                viewMode === 'grid'
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                  : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
                viewMode === 'timeline'
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                  : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Timeline</span>
            </button>
          </div>

          {viewMode === 'grid' && (
            <div className="relative w-52 hidden md:block">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search all logs..."
                className="w-full h-8 pl-8 pr-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>
          )}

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
            disabled={timelineLoading}
            className="h-8 px-3 rounded-md bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[var(--text-dim)] ${timelineLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 w-full p-5 overflow-y-auto min-h-0 flex flex-col">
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
        ) : viewMode === 'grid' ? (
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
        ) : (
          /* Unified Cross-Service Log Timeline */
          <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-card)] border border-[var(--border)] rounded-lg overflow-hidden">
            {/* Service Selection Strip */}
            <div className="px-4 py-2 bg-[var(--bg-elevated)] border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto flex-1 min-w-0 py-0.5">
                <span className="text-[11px] font-semibold text-[var(--text-dim)] mr-1 shrink-0">Services:</span>
                {activeServices.map(svc => {
                  const isSelected = timelineServices.has(svc.name);
                  return (
                    <button
                      key={svc.name}
                      type="button"
                      onClick={() => toggleTimelineService(svc.name)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono border transition flex items-center gap-1 cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                          : 'bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {isSelected ? <CheckSquare className="w-3 h-3" /> : <Square className="w-3 h-3" />}
                      <span>{svc.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTimelineServices(new Set(activeServices.map(s => s.name)))}
                  className="text-[var(--text-main)] hover:underline cursor-pointer font-medium"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineServices(new Set())}
                  className="text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer font-medium"
                >
                  None
                </button>
              </div>
            </div>

            {/* Unified Filter Toolbar */}
            <div className="px-4 py-2.5 bg-[var(--bg-card)] border-b border-[var(--border)] flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={timelineQuery}
                  onChange={(e) => setTimelineQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && fetchUnifiedTimeline()}
                  placeholder="Trace order_id, user_id, request_id... (supports & and |)"
                  className="w-full h-8 pl-8 pr-3 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                />
              </div>

              <select
                value={timelineLevel}
                onChange={(e) => setTimelineLevel(e.target.value)}
                className="h-8 px-2.5 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] outline-none cursor-pointer"
              >
                <option value="ALL">All Levels</option>
                <option value="ERROR">ERROR</option>
                <option value="WARN">WARN</option>
                <option value="INFO">INFO</option>
                <option value="DEBUG">DEBUG</option>
              </select>

              <select
                value={timelineLimit}
                onChange={(e) => setTimelineLimit(Number(e.target.value))}
                className="h-8 px-2.5 text-xs bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md text-[var(--text-main)] font-mono outline-none cursor-pointer"
              >
                <option value={200}>200 / svc</option>
                <option value={500}>500 / svc</option>
                <option value={1000}>1000 / svc</option>
                <option value={2000}>2000 / svc</option>
              </select>

              <button
                type="button"
                onClick={() => setTimelineSortAsc(prev => !prev)}
                className="h-8 px-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-main)] flex items-center gap-1.5 cursor-pointer transition"
                title="Toggle timestamp sort order"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-dim)]" />
                <span>{timelineSortAsc ? 'Oldest First' : 'Newest First'}</span>
              </button>

              <button
                type="button"
                onClick={fetchUnifiedTimeline}
                className="h-8 px-3.5 rounded-md bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] text-[var(--btn-primary-text)] text-xs font-semibold cursor-pointer transition"
              >
                {timelineLoading ? 'Searching...' : 'Search'}
              </button>
            </div>

            {/* Summary Strip */}
            <div className="px-4 py-1.5 bg-[var(--bg-elevated)] border-b border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--text-dim)] font-mono shrink-0">
              <span>
                {filteredTimelineEntries.length} entries across {timelineServices.size} services
              </span>
              {timelineErrors.length > 0 && (
                <span className="text-rose-400 truncate max-w-md" title={timelineErrors.join(' | ')}>
                  {timelineErrors.length} service(s) failed: {timelineErrors[0]}
                </span>
              )}
            </div>

            {/* Merged Timeline Rows */}
            <div className="flex-1 overflow-y-auto p-3 bg-[var(--terminal-bg)] font-mono text-[11px] leading-relaxed min-h-0">
              {filteredTimelineEntries.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                  {timelineLoading ? 'Searching across services...' : 'No matching log entries.'}
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredTimelineEntries.slice(0, 1000).map((l, idx) => {
                    const baseMessage = l.message || (!l.extra ? l.raw : '');
                    const combinedText = l.extraSummary
                      ? baseMessage
                        ? `${baseMessage}  ${l.extraSummary}`
                        : l.extraSummary
                      : baseMessage;
                    const isLong = combinedText.length > INLINE_CHAR_LIMIT;
                    const displayedExtra = l.extraSummary
                      ? (() => {
                          const remaining = Math.max(40, INLINE_CHAR_LIMIT - baseMessage.length);
                          return l.extraSummary.length > remaining
                            ? `${l.extraSummary.slice(0, remaining)}...`
                            : l.extraSummary;
                        })()
                      : '';
                    const displayedMessage =
                      baseMessage.length > INLINE_CHAR_LIMIT
                        ? `${baseMessage.slice(0, INLINE_CHAR_LIMIT)}...`
                        : baseMessage;

                    const lvlColor =
                      l.level === 'ERROR'
                        ? 'text-rose-400 bg-rose-500/15 border-rose-500/30'
                        : l.level === 'WARN'
                        ? 'text-amber-400 bg-amber-500/15 border-amber-500/30'
                        : l.level === 'DEBUG'
                        ? 'text-zinc-400 bg-zinc-500/15 border-zinc-500/30'
                        : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25';

                    return (
                      <div
                        key={`${l.serviceName}-${l.lineNumber}-${idx}`}
                        className="px-2 py-1.5 rounded hover:bg-white/[0.04] border-b border-white/[0.03] last:border-b-0 select-text flex items-start justify-between gap-2"
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1 break-words">
                          {l.timestamp && (
                            <span className="text-[var(--text-muted)] shrink-0 text-[10px] pt-0.5 tabular-nums">
                              {formatLogTimestamp(l.timestamp, false)}
                            </span>
                          )}
                          <span className="px-1.5 py-0.2 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-main)] text-[10px] font-semibold shrink-0 mt-0.5">
                            {l.serviceName}
                          </span>
                          {l.level && (
                            <span className={`px-1.5 py-0.2 rounded border text-[9px] font-semibold shrink-0 mt-0.5 ${lvlColor}`}>
                              {l.level}
                            </span>
                          )}
                          <div className="min-w-0 flex-1 text-[var(--terminal-text)] break-words">
                            {l.caller && (
                              <span className="text-[var(--text-muted)] mr-1.5 text-[10px]">{l.caller}</span>
                            )}
                            <span>{displayedMessage}</span>
                            {displayedExtra && (
                              <span className="text-[var(--text-dim)] ml-2 text-[10.5px]">
                                {displayedExtra}
                              </span>
                            )}
                          </div>
                        </div>

                        {(isLong || l.extraObj) && (
                          <button
                            type="button"
                            onClick={() => setDetailTarget({ line: l, service: l.serviceName })}
                            className="p-1 rounded hover:bg-[var(--bg-elevated)] text-[var(--text-dim)] hover:text-[var(--text-main)] shrink-0 cursor-pointer transition"
                            title="View details"
                            aria-label="View details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <LogDetailModal
        detailLogLine={detailTarget?.line || null}
        serviceLabel={detailTarget?.service}
        onClose={() => setDetailTarget(null)}
      />
    </div>
  );
};
