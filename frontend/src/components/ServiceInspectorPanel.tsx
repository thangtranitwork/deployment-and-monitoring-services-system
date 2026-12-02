import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Terminal,
  Activity,
  Cpu,
  RefreshCw,
  Search,
  Copy,
  Check,
  Maximize2,
  Minimize2
} from 'lucide-react';

interface LogEntry {
  lineNumber: number;
  content: string;
  timestamp?: string;
}

interface LogsApiResponse {
  files?: string[];
  content?: LogEntry[];
  totalLines?: number;
  filteredLines?: number;
  file?: string;
}

interface PprofInfo {
  Goroutines?: number;
  HeapAlloc?: number;
  HeapSys?: number;
  HeapIdle?: number;
  HeapInuse?: number;
}

interface CommandStat {
  command: string;
  requestCount: number;
  requestsPerSecond: number;
  avgExecutionTime: string;
  p50: string;
  p90: string;
  p99: string;
  lastRequestTime?: string;
  pendingCount: number;
}

interface StatsApiResponse {
  pprofInfo?: PprofInfo;
  commandStats?: CommandStat[];
}

export interface ServiceInspectorPanelProps {
  serviceName: string;
  currentEnv: string;
  statsPort?: string;
  devAgentUrl?: string;
  stgAgentUrl?: string;
  prodAgentUrl?: string;
  refreshSignal?: number;
  globalQuery?: string;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  compact?: boolean;
}

function resolveServiceBaseUrl(
  currentEnv: string,
  statsPort?: string,
  devAgentUrl?: string,
  stgAgentUrl?: string,
  prodAgentUrl?: string
): string | null {
  if (!statsPort || statsPort === 'N/A') return null;
  const agentUrl =
    currentEnv === 'Development'
      ? devAgentUrl
      : currentEnv === 'Staging'
      ? stgAgentUrl
      : prodAgentUrl;

  let host = window.location.hostname || 'localhost';
  if (agentUrl) {
    try {
      host = new URL(agentUrl).hostname;
    } catch {
      // keep default hostname
    }
  }
  return `http://${host}:${statsPort}`;
}

interface ParsedLogLine {
  lineNumber: number;
  raw: string;
  level: string;
  timestamp: string;
  caller: string;
  message: string;
  extra: string;
}

function parseLogEntry(entry: LogEntry): ParsedLogLine {
  const raw = entry.content || '';
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object') {
      const level = String(obj.L || obj.level || obj.severity || '').toUpperCase();
      const timestamp = String(obj.timestamp || obj.ts || obj.time || entry.timestamp || '');
      const caller = String(obj.C || obj.caller || '');
      const message = String(obj.M || obj.msg || obj.message || '');
      const rest: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (!['L', 'level', 'severity', 'timestamp', 'ts', 'time', 'C', 'caller', 'M', 'msg', 'message'].includes(k)) {
          rest[k] = v;
        }
      }
      const extraKeys = Object.keys(rest);
      const extra = extraKeys.length > 0 ? JSON.stringify(rest) : '';
      return { lineNumber: entry.lineNumber, raw, level, timestamp, caller, message, extra };
    }
  } catch {
    // plain text line
  }
  return {
    lineNumber: entry.lineNumber,
    raw,
    level: '',
    timestamp: entry.timestamp || '',
    caller: '',
    message: raw,
    extra: ''
  };
}

function formatBytesToMB(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0.00 MB';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ServiceInspectorPanel: React.FC<ServiceInspectorPanelProps> = ({
  serviceName,
  currentEnv,
  statsPort,
  devAgentUrl,
  stgAgentUrl,
  prodAgentUrl,
  refreshSignal,
  globalQuery,
  isExpanded,
  onToggleExpand,
  compact = false
}) => {
  const [activeTab, setActiveTab] = useState<'logs' | 'stats' | 'pprof'>('logs');

  // Logs state
  const [logFiles, setLogFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [logLines, setLogLines] = useState<LogEntry[]>([]);
  const [logQuery, setLogQuery] = useState<string>(globalQuery || '');
  const [debouncedQuery, setDebouncedQuery] = useState<string>(globalQuery || '');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [lineCount, setLineCount] = useState<number>(200);
  const [rawMode, setRawMode] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [expandedLogLines, setExpandedLogLines] = useState<Record<number, boolean>>({});
  const [logsLoading, setLogsLoading] = useState<boolean>(false);
  const [logsError, setLogsError] = useState<string>('');

  // Stats state
  const [statsData, setStatsData] = useState<StatsApiResponse | null>(null);
  const [statsFilter, setStatsFilter] = useState<string>('');
  const [statsLoading, setStatsLoading] = useState<boolean>(false);
  const [statsError, setStatsError] = useState<string>('');

  // Pprof state
  const [pprofType, setPprofType] = useState<string>('goroutine');
  const [pprofContent, setPprofContent] = useState<string>('');
  const [pprofLoading, setPprofLoading] = useState<boolean>(false);
  const [pprofError, setPprofError] = useState<string>('');
  const [copiedPprof, setCopiedPprof] = useState<boolean>(false);

  useEffect(() => {
    if (globalQuery !== undefined) {
      setLogQuery(globalQuery);
    }
  }, [globalQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(logQuery);
    }, 350);
    return () => clearTimeout(timer);
  }, [logQuery]);

  const serviceBaseUrl = useMemo(
    () => resolveServiceBaseUrl(currentEnv, statsPort, devAgentUrl, stgAgentUrl, prodAgentUrl),
    [currentEnv, statsPort, devAgentUrl, stgAgentUrl, prodAgentUrl]
  );

  const fetchLogs = useCallback(async () => {
    if (!serviceName || !serviceBaseUrl) {
      setLogsError(serviceName ? 'No active stats port for this service.' : '');
      return;
    }
    setLogsLoading(true);
    setLogsError('');
    try {
      const fetchLines = levelFilter !== 'ALL' || debouncedQuery.trim() !== '' ? 2000 : lineCount;
      const targetFile = selectedFile || 'logs/app.log';
      const params = new URLSearchParams({
        file: targetFile,
        limit: String(fetchLines)
      });
      const trimmedQ = debouncedQuery.trim();
      if (trimmedQ && !trimmedQ.includes('&') && !trimmedQ.includes('|')) {
        params.set('q', trimmedQ);
      } else if (trimmedQ.includes('&') && !trimmedQ.includes('|')) {
        const firstTerm = trimmedQ.split('&').map(t => t.trim()).find(Boolean);
        if (firstTerm) params.set('q', firstTerm);
      }

      const res = await fetch(`${serviceBaseUrl}/api/logs?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      let data: LogsApiResponse = await res.json();

      if (
        !selectedFile &&
        Array.isArray(data.files) &&
        data.files.length > 0 &&
        (!Array.isArray(data.content) || data.content.length === 0) &&
        data.files[0] !== targetFile
      ) {
        params.set('file', data.files[0]);
        const retryRes = await fetch(`${serviceBaseUrl}/api/logs?${params.toString()}`);
        if (retryRes.ok) {
          data = await retryRes.json();
        }
      }

      if (Array.isArray(data.files) && data.files.length > 0) {
        setLogFiles(data.files);
        if (!selectedFile) {
          setSelectedFile(data.file || data.files[0]);
        }
      }
      setLogLines(Array.isArray(data.content) ? data.content : []);
    } catch (err: any) {
      setLogsError(err.message || 'Failed to load logs');
    } finally {
      setLogsLoading(false);
    }
  }, [serviceName, serviceBaseUrl, selectedFile, debouncedQuery, lineCount, levelFilter]);

  const fetchStats = useCallback(async () => {
    if (!serviceName || !serviceBaseUrl) {
      setStatsError(serviceName ? 'No active stats port for this service.' : '');
      return;
    }
    setStatsLoading(true);
    setStatsError('');
    try {
      const res = await fetch(`${serviceBaseUrl}/api/stats`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: StatsApiResponse = await res.json();
      setStatsData(data);
    } catch (err: any) {
      setStatsError(err.message || 'Failed to load stats');
    } finally {
      setStatsLoading(false);
    }
  }, [serviceName, serviceBaseUrl]);

  const fetchPprof = useCallback(async () => {
    if (!serviceName) return;
    setPprofLoading(true);
    setPprofError('');
    try {
      const res = await fetch(
        `/api/inspector/pprof/${encodeURIComponent(serviceName)}?env=${encodeURIComponent(currentEnv)}&profile_type=${encodeURIComponent(pprofType)}`
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setPprofContent(data.content || '');
    } catch (err: any) {
      setPprofError(err.message || 'Failed to load profile');
    } finally {
      setPprofLoading(false);
    }
  }, [serviceName, currentEnv, pprofType]);

  useEffect(() => {
    if (activeTab === 'logs') {
      fetchLogs();
    } else if (activeTab === 'stats') {
      fetchStats();
    } else if (activeTab === 'pprof') {
      fetchPprof();
    }
  }, [activeTab, fetchLogs, fetchStats, fetchPprof, refreshSignal]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      if (activeTab === 'logs') fetchLogs();
      else if (activeTab === 'stats') fetchStats();
    }, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, activeTab, fetchLogs, fetchStats]);

  const parsedLogs = useMemo(() => {
    const q = logQuery.toLowerCase().trim();
    return logLines
      .map(parseLogEntry)
      .filter(item => {
        if (levelFilter !== 'ALL') {
          if (item.level) {
            if (item.level !== levelFilter) return false;
          } else {
            const upper = item.raw.toUpperCase();
            if (!upper.includes(`[${levelFilter}]`) && !upper.includes(` ${levelFilter} `)) {
              return false;
            }
          }
        }
        if (q) {
          const lowerRaw = item.raw.toLowerCase();
          const matched = q.split('|').some(orGroup => {
            const andTerms = orGroup
              .split('&')
              .map(t => t.trim())
              .filter(Boolean);
            if (andTerms.length === 0) return false;
            return andTerms.every(term => lowerRaw.includes(term));
          });
          if (!matched) return false;
        }
        return true;
      });
  }, [logLines, levelFilter, logQuery]);

  const filteredCommands = useMemo(() => {
    const list = statsData?.commandStats || [];
    const sorted = [...list].sort((a, b) => b.requestCount - a.requestCount);
    if (!statsFilter.trim()) return sorted;
    const q = statsFilter.toLowerCase().trim();
    return sorted.filter(c => c.command.toLowerCase().includes(q));
  }, [statsData, statsFilter]);

  const handleRefreshCurrent = () => {
    if (activeTab === 'logs') fetchLogs();
    else if (activeTab === 'stats') fetchStats();
    else fetchPprof();
  };

  const handleCopyPprof = () => {
    if (!pprofContent) return;
    navigator.clipboard.writeText(pprofContent);
    setCopiedPprof(true);
    setTimeout(() => setCopiedPprof(false), 2000);
  };

  const isLoading =
    activeTab === 'logs' ? logsLoading : activeTab === 'stats' ? statsLoading : pprofLoading;

  return (
    <div className="w-full h-full flex flex-col bg-[var(--bg-card)] border border-[var(--border)] rounded-lg overflow-hidden">
      {/* Header Row 1: Service Title + Quick Actions */}
      <div className="h-10 px-3.5 bg-[var(--bg-elevated)] border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          <span className="font-semibold text-xs text-[var(--text-main)] truncate" title={serviceName}>
            {serviceName}
          </span>
          {statsPort && statsPort !== 'N/A' && (
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-dim)] shrink-0">
              :{statsPort}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAutoRefresh(prev => !prev)}
            className={`h-6 px-2 rounded border text-[10px] font-medium cursor-pointer transition ${
              autoRefresh
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : 'bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
            }`}
            title="Auto-refresh every 5s"
          >
            Live
          </button>

          <button
            type="button"
            onClick={handleRefreshCurrent}
            disabled={isLoading}
            className="h-6 w-6 flex items-center justify-center rounded bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition"
            title="Refresh"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="h-6 w-6 flex items-center justify-center rounded bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer transition"
              title={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            </button>
          )}
        </div>
      </div>

      {/* Header Row 2: Sub-tabs */}
      <div className="px-3.5 py-1.5 bg-[var(--bg-card)] border-b border-[var(--border)] flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition ${
            activeTab === 'logs'
              ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
              : 'text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          <Terminal className="w-3 h-3" />
          <span>Logs</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('stats')}
          className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition ${
            activeTab === 'stats'
              ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
              : 'text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          <Activity className="w-3 h-3" />
          <span>Stats</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('pprof')}
          className={`px-2.5 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition ${
            activeTab === 'pprof'
              ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
              : 'text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          <Cpu className="w-3 h-3" />
          <span>Profiler</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'logs' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Logs Filter Bar */}
          <div className="px-3 py-2 bg-[var(--bg-card)] border-b border-[var(--border)] flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative flex-1 min-w-[140px]">
              <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchLogs()}
                placeholder="Filter logs..."
                className="w-full h-7 pl-7 pr-2.5 text-[11px] bg-[var(--bg-elevated)] border border-[var(--border)] rounded text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
              />
            </div>

            {logFiles.length > 1 && (
              <select
                value={selectedFile}
                onChange={(e) => setSelectedFile(e.target.value)}
                className="h-7 px-2 text-[11px] bg-[var(--bg-elevated)] border border-[var(--border)] rounded text-[var(--text-main)] font-mono outline-none cursor-pointer"
              >
                {logFiles.map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            )}

            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="h-7 px-2 text-[11px] bg-[var(--bg-elevated)] border border-[var(--border)] rounded text-[var(--text-main)] outline-none cursor-pointer"
            >
              <option value="ALL">All Levels</option>
              <option value="ERROR">ERROR</option>
              <option value="WARN">WARN</option>
              <option value="INFO">INFO</option>
              <option value="DEBUG">DEBUG</option>
            </select>

            {!compact && (
              <select
                value={lineCount}
                onChange={(e) => setLineCount(Number(e.target.value))}
                className="h-7 px-2 text-[11px] bg-[var(--bg-elevated)] border border-[var(--border)] rounded text-[var(--text-main)] font-mono outline-none cursor-pointer"
              >
                <option value={100}>100 lines</option>
                <option value={200}>200 lines</option>
                <option value={500}>500 lines</option>
                <option value={1000}>1000 lines</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setRawMode(prev => !prev)}
              className={`h-7 px-2 rounded border text-[11px] font-medium cursor-pointer transition ${
                rawMode
                  ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
              }`}
            >
              Raw
            </button>
          </div>

          {/* Logs Stream */}
          <div className="flex-1 overflow-y-auto p-3 bg-[var(--terminal-bg)] font-mono text-[11px] leading-relaxed min-h-0">
            {logsError ? (
              <div className="p-3 rounded bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {logsError}
              </div>
            ) : parsedLogs.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[var(--text-muted)] text-xs">
                {logsLoading ? 'Loading logs...' : 'No matching log entries.'}
              </div>
            ) : rawMode ? (
              <pre className="whitespace-pre-wrap break-all text-[var(--terminal-text)] select-text">
                {parsedLogs.map(l => l.raw).join('\n')}
              </pre>
            ) : (
              <div className="space-y-1">
                {parsedLogs.map((l, idx) => {
                  const rowKey = l.lineNumber || idx;
                  const isPayloadOpen = !!expandedLogLines[rowKey];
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
                      key={`${rowKey}-${idx}`}
                      className="px-2 py-1.5 rounded hover:bg-white/[0.04] border-b border-white/[0.03] last:border-b-0 select-text"
                    >
                      <div className="flex items-start gap-2 break-words">
                        {l.timestamp && (
                          <span className="text-[var(--text-muted)] shrink-0 text-[10px] pt-0.5 tabular-nums">
                            {l.timestamp.replace('T', ' ').slice(11, 19) || l.timestamp.slice(0, 19)}
                          </span>
                        )}
                        {l.level && (
                          <span className={`px-1.5 py-0.2 rounded border text-[9px] font-semibold shrink-0 mt-0.5 ${lvlColor}`}>
                            {l.level}
                          </span>
                        )}
                        <div className="min-w-0 flex-1 text-[var(--terminal-text)] break-words">
                          {l.caller && (
                            <span className="text-[var(--text-muted)] mr-1.5 text-[10px]">{l.caller}</span>
                          )}
                          <span>{l.message || (!l.extra ? l.raw : '')}</span>
                          {l.extra && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLogLines(prev => ({ ...prev, [rowKey]: !prev[rowKey] }))
                              }
                              className="ml-2 px-1.5 py-0.2 rounded bg-[var(--bg-elevated)] border border-[var(--border)] text-[10px] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer align-middle"
                            >
                              {isPayloadOpen ? 'Hide JSON' : 'JSON'}
                            </button>
                          )}
                        </div>
                      </div>
                      {l.extra && isPayloadOpen && (
                        <pre className="mt-1.5 ml-14 p-2 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[10px] text-[var(--text-dim)] whitespace-pre-wrap break-words overflow-x-auto">
                          {(() => {
                            try {
                              return JSON.stringify(JSON.parse(l.extra), null, 2);
                            } catch {
                              return l.extra;
                            }
                          })()}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'stats' && (
        <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-body)] overflow-y-auto p-3.5 space-y-3">
          {statsError ? (
            <div className="p-3 rounded bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              {statsError}
            </div>
          ) : !statsData ? (
            <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
              {statsLoading ? 'Loading performance stats...' : 'No stats available.'}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
                <div className="p-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
                  <div className="text-[10px] font-medium text-[var(--text-dim)] uppercase">Goroutines</div>
                  <div className="text-sm font-semibold font-mono text-[var(--text-main)] mt-1">
                    {statsData.pprofInfo?.Goroutines ?? 0}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
                  <div className="text-[10px] font-medium text-[var(--text-dim)] uppercase">Heap Alloc</div>
                  <div className="text-sm font-semibold font-mono text-[var(--text-main)] mt-1">
                    {formatBytesToMB(statsData.pprofInfo?.HeapAlloc)}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
                  <div className="text-[10px] font-medium text-[var(--text-dim)] uppercase">Heap Inuse</div>
                  <div className="text-sm font-semibold font-mono text-[var(--text-main)] mt-1">
                    {formatBytesToMB(statsData.pprofInfo?.HeapInuse)}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
                  <div className="text-[10px] font-medium text-[var(--text-dim)] uppercase">Heap Sys</div>
                  <div className="text-sm font-semibold font-mono text-[var(--text-main)] mt-1">
                    {formatBytesToMB(statsData.pprofInfo?.HeapSys)}
                  </div>
                </div>
              </div>

              <div className="relative shrink-0">
                <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={statsFilter}
                  onChange={(e) => setStatsFilter(e.target.value)}
                  placeholder="Filter endpoints..."
                  className="w-full h-8 pl-7 pr-3 text-xs bg-[var(--bg-card)] border border-[var(--border)] rounded-md text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                />
              </div>

              <div className="border border-[var(--border)] rounded-md overflow-auto bg-[var(--bg-card)] flex-1 min-h-[180px]">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-dim)] font-semibold sticky top-0">
                      <th className="p-2">Endpoint</th>
                      <th className="p-2 text-right">Requests</th>
                      <th className="p-2 text-right">Pending</th>
                      <th className="p-2 text-right">Avg</th>
                      <th className="p-2 text-right">P90</th>
                      <th className="p-2 text-right">P99</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {filteredCommands.slice(0, 100).map((cmd, idx) => (
                      <tr key={`${cmd.command}-${idx}`} className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--bg-elevated)]/60">
                        <td className="p-2 text-[var(--text-main)] truncate max-w-[240px]" title={cmd.command}>
                          {cmd.command}
                        </td>
                        <td className="p-2 text-right text-[var(--text-main)]">{cmd.requestCount}</td>
                        <td className="p-2 text-right text-[var(--text-dim)]">{cmd.pendingCount}</td>
                        <td className="p-2 text-right text-[var(--text-dim)]">{cmd.avgExecutionTime}</td>
                        <td className="p-2 text-right text-[var(--text-dim)]">{cmd.p90}</td>
                        <td className="p-2 text-right text-amber-400">{cmd.p99}</td>
                      </tr>
                    ))}
                    {filteredCommands.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-6 text-center font-sans text-xs text-[var(--text-muted)]">
                          No command stats available.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'pprof' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-3 py-2 bg-[var(--bg-card)] border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {['goroutine', 'heap', 'allocs', 'block', 'mutex', 'threadcreate', 'cmdline'].map(pt => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setPprofType(pt)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer transition ${
                    pprofType === pt
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-dim)] hover:text-[var(--text-main)] border border-[var(--border)]'
                  }`}
                >
                  {pt}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopyPprof}
              disabled={!pprofContent}
              className="h-7 px-2.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[var(--text-main)] flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              {copiedPprof ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedPprof ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 bg-[var(--terminal-bg)] min-h-0">
            {pprofError ? (
              <div className="p-3 rounded bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {pprofError}
              </div>
            ) : pprofLoading ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                Loading {pprofType} profile...
              </div>
            ) : (
              <pre className="font-mono text-[11px] text-[var(--terminal-text)] whitespace-pre-wrap break-all leading-relaxed select-text">
                {pprofContent || 'No profile data.'}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
