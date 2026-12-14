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
  Minimize2,
  X,
  Eye
} from 'lucide-react';

export interface LogEntry {
  lineNumber: number;
  content: string;
  timestamp?: string;
}

export interface LogsApiResponse {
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
  hideHeader?: boolean;
}

export function matchesBooleanQuery(text: string, query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const lowerText = text.toLowerCase();
  return trimmed.split('|').some((orGroup) => {
    const andTerms = orGroup
      .split('&')
      .map((t) => t.trim())
      .filter(Boolean);
    if (andTerms.length === 0) return false;
    return andTerms.every((term) => lowerText.includes(term));
  });
}

export function resolveServiceBaseUrl(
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

export const INLINE_CHAR_LIMIT = 180;

export interface ParsedLogLine {
  lineNumber: number;
  raw: string;
  level: string;
  timestamp: string;
  caller: string;
  message: string;
  extra: string;
  extraObj: Record<string, unknown> | null;
  extraSummary: string;
}

function formatExtraSummary(rest: Record<string, unknown>): string {
  return Object.entries(rest)
    .map(([k, v]) => {
      if (v === null || v === undefined) return `${k}=null`;
      if (typeof v === 'string') return `${k}=${v}`;
      if (typeof v === 'number' || typeof v === 'boolean') return `${k}=${String(v)}`;
      return `${k}=${JSON.stringify(v)}`;
    })
    .join('  ');
}

function deepParseJsonStrings(val: unknown, depth = 0): unknown {
  if (depth > 5) return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        const parsed = JSON.parse(trimmed);
        return deepParseJsonStrings(parsed, depth + 1);
      } catch {
        return val;
      }
    }
    return val;
  }
  if (Array.isArray(val)) {
    return val.map(item => deepParseJsonStrings(item, depth + 1));
  }
  if (typeof val === 'object' && val !== null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = deepParseJsonStrings(v, depth + 1);
    }
    return out;
  }
  return val;
}

function tryFormatNestedJson(val: unknown): { parsed: unknown; formatted: string; isJson: boolean } {
  const unwrapped = deepParseJsonStrings(val);
  if (typeof unwrapped === 'object' && unwrapped !== null) {
    return { parsed: unwrapped, formatted: JSON.stringify(unwrapped, null, 2), isJson: true };
  }
  return { parsed: unwrapped, formatted: String(val), isJson: false };
}

const JsonHighlightView: React.FC<{ value: unknown }> = ({ value }) => {
  const jsonStr = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  const tokens = jsonStr.split(/("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g);

  return (
    <pre className="font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words select-text">
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (tok.startsWith('"')) {
          if (tok.endsWith(':')) {
            return (
              <span key={i} className="text-sky-400">
                {tok}
              </span>
            );
          }
          return (
            <span key={i} className="text-emerald-400">
              {tok}
            </span>
          );
        }
        if (tok === 'true' || tok === 'false') {
          return (
            <span key={i} className="text-amber-400">
              {tok}
            </span>
          );
        }
        if (tok === 'null') {
          return (
            <span key={i} className="text-zinc-500 italic">
              {tok}
            </span>
          );
        }
        if (/^-?\d/.test(tok)) {
          return (
            <span key={i} className="text-purple-400">
              {tok}
            </span>
          );
        }
        return (
          <span key={i} className="text-[var(--text-dim)]">
            {tok}
          </span>
        );
      })}
    </pre>
  );
};

export function parseLogEntry(entry: LogEntry): ParsedLogLine {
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
      const extraObj = extraKeys.length > 0 ? rest : null;
      const extraSummary = extraKeys.length > 0 ? formatExtraSummary(rest) : '';
      return { lineNumber: entry.lineNumber, raw, level, timestamp, caller, message, extra, extraObj, extraSummary };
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
    extra: '',
    extraObj: null,
    extraSummary: ''
  };
}

function formatBytesToMB(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0.00 MB';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatLogTimestamp(ts?: string, includeDate = false): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (!Number.isNaN(d.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    if (!includeDate) return time;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${time}`;
  }
  const cleaned = ts.replace('T', ' ').replace(/([+-]\d{2}:\d{2}|Z)$/, '');
  return includeDate ? cleaned.slice(0, 19) : cleaned.slice(11, 19) || cleaned.slice(0, 19);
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
  compact = false,
  hideHeader = false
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
  const [detailLogLine, setDetailLogLine] = useState<ParsedLogLine | null>(null);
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
        if (q && !matchesBooleanQuery(item.raw, q)) {
          return false;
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
      {!hideHeader && (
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
      )}

      {/* Header Row 2: Sub-tabs */}
      <div className="px-3.5 py-1.5 bg-[var(--bg-card)] border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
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

        {hideHeader && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setAutoRefresh(prev => !prev)}
              className={`h-7 px-2.5 rounded border text-[11px] font-medium cursor-pointer transition ${
                autoRefresh
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                  : 'bg-[var(--bg-elevated)] border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-main)]'
              }`}
              title="Auto-refresh every 5s"
            >
              Live
            </button>
            <button
              type="button"
              onClick={handleRefreshCurrent}
              disabled={isLoading}
              className="h-7 px-2.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] hover:border-[var(--border-strong)] text-[var(--text-dim)] hover:text-[var(--text-main)] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition"
              title="Refresh"
            >
              <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        )}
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
                      key={`${rowKey}-${idx}`}
                      className="px-2 py-1.5 rounded hover:bg-white/[0.04] border-b border-white/[0.03] last:border-b-0 select-text flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1 break-words">
                        {l.timestamp && (
                          <span className="text-[var(--text-muted)] shrink-0 text-[10px] pt-0.5 tabular-nums">
                            {formatLogTimestamp(l.timestamp, false)}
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
                          onClick={() => setDetailLogLine(l)}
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

      <LogDetailModal
        detailLogLine={detailLogLine}
        onClose={() => setDetailLogLine(null)}
      />
    </div>
  );
};

export const LogDetailModal: React.FC<{
  detailLogLine: ParsedLogLine | null;
  onClose: () => void;
  serviceLabel?: string;
}> = ({ detailLogLine, onClose, serviceLabel }) => {
  const [detailTab, setDetailTab] = useState<'fields' | 'raw'>('fields');
  const [copiedDetail, setCopiedDetail] = useState<boolean>(false);

  useEffect(() => {
    if (detailLogLine) {
      setDetailTab(detailLogLine.extraObj ? 'fields' : 'raw');
      setCopiedDetail(false);
    }
  }, [detailLogLine]);

  if (!detailLogLine) return null;

  return (
    <div
      className="fixed inset-0 z-[200] bg-[var(--modal-overlay)] backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-2xl flex flex-col overflow-hidden text-[var(--text-main)] font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[var(--bg-elevated)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {serviceLabel && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shrink-0">
                {serviceLabel}
              </span>
            )}
            {detailLogLine.level && (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-main)] shrink-0">
                {detailLogLine.level}
              </span>
            )}
            <span className="text-xs font-mono text-[var(--text-dim)] truncate">
              {detailLogLine.timestamp
                ? formatLogTimestamp(detailLogLine.timestamp, true)
                : `Line ${detailLogLine.lineNumber}`}
            </span>
            {detailLogLine.caller && (
              <span className="text-xs font-mono text-[var(--text-muted)] truncate">
                {detailLogLine.caller}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center bg-[var(--bg-card)] border border-[var(--border)] rounded-md p-0.5">
              <button
                type="button"
                onClick={() => setDetailTab('fields')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition ${
                  detailTab === 'fields'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                }`}
              >
                Fields
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('raw')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition ${
                  detailTab === 'raw'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                    : 'text-[var(--text-dim)] hover:text-[var(--text-main)]'
                }`}
              >
                Raw JSON
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                let textToCopy = detailLogLine.raw;
                try {
                  textToCopy = JSON.stringify(JSON.parse(detailLogLine.raw), null, 2);
                } catch {
                  // keep raw
                }
                navigator.clipboard.writeText(textToCopy);
                setCopiedDetail(true);
                setTimeout(() => setCopiedDetail(false), 2000);
              }}
              className="h-7 px-2.5 rounded border border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
            >
              {copiedDetail ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copiedDetail ? 'Copied' : 'Copy'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {detailLogLine.message && (
          <div className="px-5 py-2.5 border-b border-[var(--border)] bg-[var(--bg-card)] text-xs font-mono text-[var(--text-main)] shrink-0">
            {detailLogLine.message}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 bg-[var(--bg-body)] min-h-0">
          {detailTab === 'fields' && detailLogLine.extraObj ? (
            <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--bg-card)]">
              <table className="w-full table-fixed text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-dim)] font-semibold">
                    <th className="p-2.5 w-44">Field</th>
                    <th className="p-2.5">Value</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-[11px]">
                  {Object.entries(detailLogLine.extraObj).map(([key, val]) => {
                    const { parsed, formatted, isJson } = tryFormatNestedJson(val);
                    return (
                      <tr key={key} className="border-b border-[var(--border)] last:border-b-0 align-top">
                        <td className="p-2.5 w-44 text-[var(--text-dim)] font-semibold break-words">{key}</td>
                        <td className="p-2.5 min-w-0 text-[var(--text-main)] break-all">
                          {isJson ? (
                            <div className="relative group p-2.5 rounded bg-[var(--bg-elevated)] border border-[var(--border)] overflow-x-auto max-h-[420px] overflow-y-auto">
                              <button
                                type="button"
                                onClick={() => navigator.clipboard.writeText(formatted)}
                                className="sticky top-0 float-right ml-2 px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[10px] text-[var(--text-dim)] hover:text-[var(--text-main)] opacity-80 hover:opacity-100 cursor-pointer"
                                title="Copy JSON"
                              >
                                Copy
                              </button>
                              <JsonHighlightView value={parsed} />
                            </div>
                          ) : (
                            <span className="whitespace-pre-wrap break-words">{formatted}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[var(--terminal-bg)] border border-[var(--border)] overflow-x-auto">
              <JsonHighlightView
                value={(() => {
                  try {
                    return deepParseJsonStrings(JSON.parse(detailLogLine.raw));
                  } catch {
                    return detailLogLine.raw;
                  }
                })()}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
